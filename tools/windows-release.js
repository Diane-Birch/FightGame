// Build both files from one committed revision, never from a dirty worktree.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'});
const rev=git('rev-parse','HEAD').trim();
const dir=path.join(root,'work','release-'+rev.slice(0,10));
fs.mkdirSync(dir,{recursive:true});
const base=path.join(dir,'FightGame-'+rev.slice(0,10));
const source=git('show',rev+':tools/update-fightgame.ps1');
const files=['Play.html','mini/duel.js','server/index.js','server/league.js','server/cloud.js','server/schema.sql'];
git('archive','--format=zip','--output='+base+'.zip',rev,'--',...files);
const hash=createHash('sha256').update(fs.readFileSync(base+'.zip')).digest('hex');
fs.writeFileSync(base+'.ps1',source.replace('__ZIP_SHA256__',hash));
console.log(base,hash);
