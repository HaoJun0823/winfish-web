#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Build or verify exact committed source archive (never working-tree files)."""
import argparse,json,pathlib,subprocess,zipfile
from client_source import committed_sources,archive_bytes,verify_archive,write_new_or_identical,MAX_TOTAL
ROOT=pathlib.Path(__file__).resolve().parents[1]
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("out",nargs="?",default="release")
    p.add_argument("--expect-commit");p.add_argument("--expect-poplib");p.add_argument("--verify",type=pathlib.Path)
    a=p.parse_args()
    try:
        identity,files=committed_sources(ROOT,a.expect_commit,a.expect_poplib)
        if a.verify:
            if not a.verify.is_file() or a.verify.is_symlink() or a.verify.stat().st_size>MAX_TOTAL+8*1024*1024:raise ValueError("Missing, linked or oversized source archive")
            raw=a.verify.read_bytes();target=a.verify
        else:raw=archive_bytes(identity,files);target=(ROOT/a.out).resolve()/f"WinFish-Web-{identity['gameVersion']}-source.zip"
        report=verify_archive(raw,identity,files)
        if not a.verify:write_new_or_identical(target,raw)
        print(json.dumps({"status":"passed","path":str(target),**report},indent=2));return 0
    except (OSError,ValueError,KeyError,subprocess.CalledProcessError,zipfile.BadZipFile) as error:
        print(json.dumps({"status":"failed","error":str(error)},indent=2));return 1
if __name__=="__main__":raise SystemExit(main())
