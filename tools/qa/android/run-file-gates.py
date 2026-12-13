#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Run the actual platform-independent Java export gates, without an SDK.
Exit 2: Java toolchain missing. Exit 1: compile/test failure.
This never builds an APK or asserts Android runtime acceptance.
"""
import hashlib,json,pathlib,shutil,subprocess,tempfile
ROOT=pathlib.Path(__file__).resolve().parents[3]
SOURCE=ROOT/"packaging/android/app/src/main/java/io/github/haojun0823/winfishweb"
QA=ROOT/"tools/qa/android"
def run(args):
    result=subprocess.run(args,cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=120)
    return {"exit":result.returncode,"output":result.stdout}
def main():
    report={"scope":"JVM production FileOperationGate and ExportPayload only; no Android SDK, Activity, SAF or WebView execution","tests":[]}
    if not shutil.which("javac") or not shutil.which("java"):
        report.update(status="blocked",reason="JDK 17 or later is required");print(json.dumps(report,indent=2));return 2
    files=[SOURCE/"ExportPayload.java",SOURCE/"FileOperationGate.java",QA/"ExportPayloadTest.java",QA/"FileOperationGateTest.java"]
    try:
        report["sources"]={f.relative_to(ROOT).as_posix():hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
        report["javac"]=run(["javac","-version"])
        with tempfile.TemporaryDirectory(prefix="winfish-jvm-gates-") as out:
            report["compile"]=run(["javac","--release","17","-d",out,*map(str,files)])
            if report["compile"]["exit"]==0:
                for name in ["FileOperationGateTest","ExportPayloadTest"]:
                    result=run(["java","-Xmx256m","-cp",out,"io.github.haojun0823.winfishweb."+name])
                    report["tests"].append({"name":name,**result})
        ok=report["compile"]["exit"]==0 and len(report["tests"])==2 and all(x["exit"]==0 for x in report["tests"])
        report["status"]="passed" if ok else "failed"
    except (OSError,subprocess.TimeoutExpired) as error:
        report.update(status="failed",reason=str(error));ok=False
    print(json.dumps(report,indent=2));return 0 if ok else 1
if __name__=="__main__":raise SystemExit(main())
