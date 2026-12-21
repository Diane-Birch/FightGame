"""One build-time origin for the two mobile WebViews and network policies."""
from pathlib import Path
import os
import re
from urllib.parse import urlsplit


def arena_origin():
    url = urlsplit(os.environ.get('HOTPOT_ORIGIN', ''))
    host = url.hostname or ''
    if (url.scheme not in ('http', 'https') or url.username is not None
            or url.query or url.fragment or url.path not in ('', '/')
            or not re.fullmatch(r'[a-z0-9.-]+', host) or url.port == 0):
        raise ValueError('Set HOTPOT_ORIGIN to the game origin, e.g. https://arena.example.org')
    default = 443 if url.scheme == 'https' else 80
    port = f':{url.port}' if url.port and url.port != default else ''
    return f'{url.scheme}://{host}{port}/', host, url.scheme == 'http'


def android_files():
    site, host, plain = arena_origin()
    root = Path(__file__).resolve().parents[1] / 'work' / 'android'
    (root / 'assets').mkdir(parents=True, exist_ok=True)
    (root / 'res/xml').mkdir(parents=True, exist_ok=True)
    (root / 'assets/arena.url').write_text(site, encoding='ascii')
    exception = (f'<domain-config cleartextTrafficPermitted="true">'
                 f'<domain includeSubdomains="false">{host}</domain></domain-config>') if plain else ''
    (root / 'res/xml/arena_network.xml').write_text(
        '<network-security-config><base-config cleartextTrafficPermitted="false"/>'
        + exception + '</network-security-config>', encoding='ascii')


if __name__ == '__main__':
    android_files()
