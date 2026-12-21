"""Build the iPhone host using public UIKit and WebKit selectors and LLVM.
Requires llvmlite (ARM64), LLVM lld with Mach-O support, and lief for checks.
No Apple credentials are read. Signing is a separate step.
"""
from pathlib import Path
import os, subprocess, shutil, plistlib, zipfile, hashlib, stat, re
from llvmlite import binding as llvm, ir
from arena_origin import arena_origin

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "work" / "ios"
OUT.mkdir(parents=True,exist_ok=True)
TRIPLE = "arm64-apple-ios15.0"
NAME = "Hotpot"
GAME = ROOT / "Hotpot-v2.5.1.html"
VERSION = "2.5.1"
IPA = ROOT / "Hotpot-v2.5.1-unsigned.ipa"
ORIGIN, HOST, CLEAR = arena_origin()

# Link-time export lists for the public APIs used by the host.
# All implementation code for these symbols lives on the iPhone.
libraries = {
    "/usr/lib/libSystem.B.dylib": ["dyld_stub_binder"],
    "/usr/lib/libobjc.A.dylib": ["_"+s for s in [
        "objc_allocateClassPair","objc_registerClassPair","objc_getClass",
        "sel_registerName","class_addMethod","objc_getProtocol","class_addProtocol",
        "objc_msgSend","objc_setAssociatedObject","objc_getAssociatedObject",
        "objc_autoreleasePoolPush","objc_autoreleasePoolPop"]],
    "/System/Library/Frameworks/UIKit.framework/UIKit": ["_UIApplicationMain"],
    "/System/Library/Frameworks/Foundation.framework/Foundation": ["_NSClassFromString"],
    "/System/Library/Frameworks/WebKit.framework/WebKit": ["_OBJC_CLASS_$_WKWebView"],
}
P=ir.IntType(8).as_pointer()
V=ir.VoidType()
I=ir.IntType(32)
U=ir.IntType(64)
B=ir.IntType(1)
Rect=ir.ArrayType(ir.DoubleType(),4)
nil=ir.Constant(P,None)
yes=ir.Constant(B,1)
no=ir.Constant(B,0)
api={}
strings={}

def signature(name,ret,*args):
    fn=ir.Function(mod,ir.FunctionType(ret,args),name)
    api[name]=fn
    return fn

def string(s):
    if s not in strings:
        data=bytearray(s.encode("utf8")+b"\x00")
        ty=ir.ArrayType(ir.IntType(8),len(data))
        val=ir.GlobalVariable(mod,ty,"k%d"%len(strings))
        val.linkage="private"
        val.global_constant=True
        val.initializer=ir.Constant(ty,data)
        val.align=1
        strings[s]=val.bitcast(P)
    return strings[s]

def call(name,*args):
    return emit.call(api[name],list(args))

def selector(name):
    return call("sel_registerName",string(name))

def cls(name):
    return call("objc_getClass",string(name))

def msg(obj,name,*args,ret=P):
    # objc_msgSend must use a concrete, non-variadic prototype on Apple arm64.
    assert name.count(":")==len(args)
    typed=ir.FunctionType(ret,[P,P]+[x.type for x in args]).as_pointer()
    dispatch=emit.bitcast(api["objc_msgSend"],typed)
    return emit.call(dispatch,[obj,selector(name),*args])

def send(obj,name,*args):
    return msg(obj,name,*args,ret=V)

def ns(value):
    return msg(cls("NSString"),"stringWithUTF8String:",string(value))

def retain_on(owner,key,value):
    call("objc_setAssociatedObject",owner,string(key),value,U(1))

def lookup(owner,key):
    return call("objc_getAssociatedObject",owner,string(key))

def start(name,ret,*args):
    global emit
    fn=signature(name,ret,*args)
    emit=ir.IRBuilder(fn.append_basic_block("entry"))
    return fn.args

def method(name,n,ret=V):
    args=start(name,ret,P,P,*([P]*n))
    return (args[0],*args[2:])

def register(name,base,protocols,methods):
    cl=call("objc_allocateClassPair",cls(base),string(name),U(0))
    for protocol in protocols:
        proto=call("objc_getProtocol",string(protocol))
        with emit.if_then(emit.icmp_unsigned("!=",proto,nil)):
            call("class_addProtocol",cl,proto)
    for sel,fn,enc in methods:
        assert sel.count(":")==len(api[fn].args)-2
        call("class_addMethod",cl,selector(sel),api[fn].bitcast(P),string(enc))
    call("objc_registerClassPair",cl)

def load_file(web):
    bundle=msg(cls("NSBundle"),"mainBundle")
    url=msg(bundle,"URLForResource:withExtension:",ns("Play"),ns("html"))
    # Supply the bundled page as a simulated response (iOS 15+), so that
    # location.host and the WebSocket Origin match without fetching the page.
    html=msg(cls("NSString"),"stringWithContentsOfURL:encoding:error:",url,U(4),nil)
    site=msg(cls("NSURL"),"URLWithString:",ns(ORIGIN))
    request=msg(cls("NSURLRequest"),"requestWithURL:",site)
    msg(web,"loadSimulatedRequest:responseHTMLString:",request,html)

def build_host():
    global mod
    llvm.initialize_all_targets()
    llvm.initialize_all_asmprinters()
    machine=llvm.Target.from_triple(TRIPLE).create_target_machine(
        reloc="pic",codemodel="small",opt=2)
    mod=ir.Module(name="Hotpot")
    mod.triple=TRIPLE
    mod.data_layout=str(machine.target_data)
    api.clear()
    strings.clear()
    signature("objc_getClass",P,P)
    signature("objc_getProtocol",P,P)
    signature("objc_allocateClassPair",P,P,P,U)
    signature("objc_registerClassPair",V,P)
    signature("objc_setAssociatedObject",V,P,P,P,U)
    signature("objc_getAssociatedObject",P,P,P)
    signature("class_addProtocol",B,P,P)
    signature("class_addMethod",B,P,P,P,P)
    signature("sel_registerName",P,P)
    signature("objc_msgSend",P,P,P)
    signature("objc_autoreleasePoolPush",P)
    signature("objc_autoreleasePoolPop",V,P)
    signature("UIApplicationMain",I,I,P.as_pointer(),P,P)

    method("launched",2,B)
    emit.ret(yes)
    method("hideOverlay",0,B)
    emit.ret(yes)
    method("landscape",0,U)
    emit.ret(U(24))
    self,=method("windowGetter",0,P)
    emit.ret(lookup(self,"hpWindow"))
    self,win=method("windowSetter",1)
    retain_on(self,"hpWindow",win)
    emit.ret_void()

    self,scene,session,options=method("connect",3)
    win=msg(msg(cls("UIWindow"),"alloc"),"initWithWindowScene:",scene)
    send(self,"setWindow:",win)
    controller=msg(cls("HotpotController"),"new")
    view=msg(controller,"view")
    send(view,"setBackgroundColor:",msg(cls("UIColor"),"blackColor"))
    cfg=msg(cls("WKWebViewConfiguration"),"new")
    send(cfg,"setAllowsInlineMediaPlayback:",yes)
    send(cfg,"setMediaTypesRequiringUserActionForPlayback:",U(0))
    web=msg(msg(cls("WKWebView"),"alloc"),"initWithFrame:configuration:",ir.Constant(Rect,None),cfg)
    send(cfg,"release")
    send(web,"setNavigationDelegate:",self)
    send(web,"setAllowsLinkPreview:",no)
    send(web,"setMultipleTouchEnabled:",yes)
    send(web,"setOpaque:",no)
    send(web,"setBackgroundColor:",msg(cls("UIColor"),"clearColor"))
    scroll=msg(web,"scrollView")
    send(scroll,"setScrollEnabled:",no)
    send(scroll,"setBounces:",no)
    send(scroll,"setContentInsetAdjustmentBehavior:",U(2))
    send(web,"setTranslatesAutoresizingMaskIntoConstraints:",no)
    send(view,"addSubview:",web)
    guide=msg(view,"safeAreaLayoutGuide")
    for edge in ("leadingAnchor","trailingAnchor","topAnchor","bottomAnchor"):
        constraint=msg(msg(web,edge),"constraintEqualToAnchor:",msg(guide,edge))
        send(constraint,"setActive:",yes)
    retain_on(self,"hpWeb",web)
    send(win,"setRootViewController:",controller)
    send(win,"makeKeyAndVisible")
    send(view,"layoutIfNeeded")
    load_file(web)
    for obj in (web,controller,win):
        send(obj,"release")
    emit.ret_void()

    self,scene=method("pauseGame",1)
    web=lookup(self,"hpWeb")
    send(web,"evaluateJavaScript:completionHandler:",ns("window.dispatchEvent(new Event('blur')); void 0"),nil)
    emit.ret_void()
    self,scene=method("disconnect",1)
    send(lookup(self,"hpWeb"),"setNavigationDelegate:",nil)
    retain_on(self,"hpWeb",nil)
    send(self,"setWindow:",nil)
    emit.ret_void()
    self,web=method("reloadGame",1)
    load_file(web)
    emit.ret_void()

    argc,argv=start("main",I,I,P.as_pointer())
    pool=call("objc_autoreleasePoolPush")
    register("HotpotApp","NSObject",["UIApplicationDelegate"],[
        ("application:didFinishLaunchingWithOptions:","launched","B@:@@")])
    register("HotpotController","UIViewController",[],[
        ("prefersStatusBarHidden","hideOverlay","B@:"),
        ("prefersHomeIndicatorAutoHidden","hideOverlay","B@:"),
        ("supportedInterfaceOrientations","landscape","Q@:")])
    register("HotpotScene","UIResponder",["UIWindowSceneDelegate","WKNavigationDelegate"],[
        ("window","windowGetter","@@:"),
        ("setWindow:","windowSetter","v@:@"),
        ("scene:willConnectToSession:options:","connect","v@:@@@"),
        ("sceneWillResignActive:","pauseGame","v@:@"),
        ("sceneDidDisconnect:","disconnect","v@:@"),
        ("webViewWebContentProcessDidTerminate:","reloadGame","v@:@")])
    result=call("UIApplicationMain",argc,argv,nil,ns("HotpotApp"))
    call("objc_autoreleasePoolPop",pool)
    emit.ret(result)
    m=llvm.parse_assembly(str(mod))
    m.verify()
    (OUT/"game.ll").write_text(str(m),encoding="utf-8")
    (OUT/"game.s").write_text(machine.emit_assembly(m),encoding="utf-8")
    (OUT/"game.o").write_bytes(machine.emit_object(m))

def link():
    ld=os.getenv("HOTPOT_LLD") or shutil.which("ld64.lld") or shutil.which("lld")
    if not ld:
        raise SystemExit("Set HOTPOT_LLD to LLVM lld (16 or later)")
    args=[ld,"-flavor","darwin","-arch","arm64","-platform_version","ios","15.0","15.0",
          "-no_adhoc_codesign","-no_fixup_chains","-pie","-headerpad","0x1000",
          "-o",NAME,"game.o"]
    for index,(path,exports) in enumerate(libraries.items()):
        tbd=OUT/f"imports{index}.tbd"
        tbd.write_text("--- !tapi-tbd\ntbd-version: 4\ntargets: [ arm64-ios ]\n"
            f"install-name: '{path}'\nexports:\n  - targets: [ arm64-ios ]\n"
            f"    symbols: [ {', '.join(exports)} ]\n...\n",encoding="ascii")
        args.extend(["-needed_library",tbd.name])
    subprocess.run(args,check=True,cwd=OUT)

def info_dict():
    orientations=["UIInterfaceOrientationLandscapeLeft","UIInterfaceOrientationLandscapeRight"]
    iconfiles=["AppIcon60x60","AppIcon40x40","AppIcon29x29"]
    return {
        "CFBundleDisplayName":"一拳下锅·联机",
        "NSAppTransportSecurity":{"NSExceptionDomains":{
            HOST:{"NSExceptionAllowsInsecureHTTPLoads":True}
        }} if CLEAR else {},
        "CFBundleName":NAME,
        "CFBundleExecutable":NAME,
        "CFBundleIdentifier":"studio.cangshan.hotpot.arena",
        "CFBundleInfoDictionaryVersion":"6.0",
        "CFBundleDevelopmentRegion":"zh_CN",
        "CFBundleShortVersionString":VERSION,
        "CFBundleVersion":"26",
        "CADisableMinimumFrameDurationOnPhone":True,
        "CFBundlePackageType":"APPL",
        "CFBundleSupportedPlatforms":["iPhoneOS"],
        "MinimumOSVersion":"15.0",
        "LSRequiresIPhoneOS":True,
        "UIDeviceFamily":[1],
        "UIRequiredDeviceCapabilities":["arm64"],
        "UISupportedInterfaceOrientations":orientations,
        "UIRequiresFullScreen":True,
        "UIStatusBarHidden":True,
        "UIViewControllerBasedStatusBarAppearance":True,
        "UILaunchScreen":{},
        "CFBundleIconFiles":iconfiles,
        "CFBundleIcons":{"CFBundlePrimaryIcon":{"CFBundleIconFiles":iconfiles,"UIPrerenderedIcon":True}},
        "UIApplicationSceneManifest":{
            "UIApplicationSupportsMultipleScenes":False,
            "UISceneConfigurations":{"UIWindowSceneSessionRoleApplication":[
                {"UISceneConfigurationName":"Game","UISceneClassName":"UIWindowScene",
                 "UISceneDelegateClassName":"HotpotScene"}]}}
    }

def verify_binary():
    import lief
    obj=lief.parse(str(OUT/NAME))
    assert obj.header.cpu_type==lief.MachO.CPU_TYPES.ARM64
    assert obj.header.file_type==lief.MachO.FILE_TYPES.EXECUTE
    assert lief.MachO.HEADER_FLAGS.PIE in obj.header.flags_list
    assert obj.has_main_command and obj.entrypoint==obj.get_symbol("_main").value
    assert str(obj.build_version.platform).endswith(".IOS")
    assert list(obj.build_version.minos)==[15,0,0]
    assert obj.get_section("__text").offset>=32+obj.header.sizeof_cmds+16
    assert not obj.has_code_signature
    assert {x.name for x in obj.libraries}==set(libraries)
    for dep in obj.dyld_info.bindings:
        assert dep.symbol.name in libraries[dep.library.name]
    assert {x.symbol.name for x in obj.dyld_info.bindings}==set(
        libraries["/usr/lib/libSystem.B.dylib"]+libraries["/usr/lib/libobjc.A.dylib"]+libraries["/System/Library/Frameworks/UIKit.framework/UIKit"])
    assert (OUT/NAME).read_bytes().find(b"HotpotScene\0")>0
    assert ORIGIN.encode() in (OUT/NAME).read_bytes()
    assert b'loadSimulatedRequest:responseHTMLString:' in (OUT/NAME).read_bytes()
    print("Mach-O ARM64, device iOS 15+, LC_MAIN, PIE, system imports and signing space verified")

def icons():
    exe=shutil.which("pwsh") or shutil.which("powershell")
    if not exe:
        raise RuntimeError("PowerShell with System.Drawing is required for the Windows icon build")
    subprocess.run([exe,"-NoProfile","-NonInteractive","-File",str(ROOT/"tools"/"ios-icons.ps1")],check=True,cwd=ROOT)
    for sz in (29,40,60):
        for factor in (2,3):
            name=f"AppIcon{sz}x{sz}@{factor}x.png"
            icon=(OUT/name).read_bytes()
            assert icon[:8]==b"\x89PNG\r\n\x1a\n" and icon[25]==2
            assert int.from_bytes(icon[16:20],"big")==int.from_bytes(icon[20:24],"big")==sz*factor
            yield name,icon

def package():
    html=GAME.read_bytes()
    assert all(word in html for word in (b"window.pack=",b"Morel.glb",b"Bolete.glb",b"Hotpot.glb","特写预览".encode()))
    assert not re.search(rb'<script\b[^>]*\bsrc\s*=',html,re.I)
    payload={NAME:(OUT/NAME).read_bytes(),"Info.plist":plistlib.dumps(info_dict(),fmt=plistlib.FMT_XML),
             "Play.html":html,"PkgInfo":b"APPL????",**dict(icons())}
    root=f"Payload/{NAME}.app/"
    draft=OUT/(IPA.name+".part")
    with zipfile.ZipFile(draft,"w") as archive:
        for folder in ("Payload/",root):
            z=zipfile.ZipInfo(folder)
            z.create_system=3
            z.external_attr=((stat.S_IFDIR|0o755)<<16)|0x10
            archive.writestr(z,b"")
        for filename,contents in payload.items():
            z=zipfile.ZipInfo(root+filename)
            z.create_system=3
            z.external_attr=(stat.S_IFREG|(0o755 if filename==NAME else 0o644))<<16
            archive.writestr(z,contents,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(draft) as archive:
        assert archive.testzip() is None
        info=plistlib.loads(archive.read(root+"Info.plist"))
        exe=archive.getinfo(root+info["CFBundleExecutable"])
        assert (exe.external_attr>>16)&0o777==0o755
        for path,expected in payload.items():
            assert archive.read(root+path)==expected
    draft.replace(IPA)
    print(IPA.name,IPA.stat().st_size,hashlib.sha256(IPA.read_bytes()).hexdigest())
    print("Payload, app plist, executable permissions, game resources, icons and CRC verified")

if __name__=="__main__":
    build_host()
    link()
    verify_binary()
    package()

