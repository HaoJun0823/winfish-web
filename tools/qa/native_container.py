# SPDX-License-Identifier: AGPL-3.0-only
"""Restricted read-only 7-Zip adapter for the current desktop target formats.

No installer execution, mounting, or extraction using archive member paths.
Caller supplies a trusted full 7-Zip executable and its expected SHA256.
Support is conditional on real decoder/format compatibility.
"""
import hashlib, json, os, pathlib, re, struct, subprocess, sys, tempfile, threading, time
P=pathlib.Path
MAX_LIST=16*1024*1024
MAX_NESTED=1024*1024*1024
MAX_ASAR=128*1024*1024
MAX_OUTER=4*1024*1024*1024
MAX_ENTRIES=100000
HEX=re.compile(r"[a-f0-9]{64}")
class Blocked(ValueError):pass
def require(ok,msg):
    if not ok:raise ValueError(msg)
def record(path,limit=MAX_OUTER):
    path=P(path)
    require(path.is_file() and not path.is_symlink(),"Missing or nonregular container input: "+str(path))
    size=path.stat().st_size
    require(0<size<=limit,"Container input exceeds limit")
    h=hashlib.sha256();n=0
    with path.open("rb") as f:
        while chunk:=f.read(1024*1024):
            n+=len(chunk);require(n<=size,"Container input changed");h.update(chunk)
    require(n==size,"Container input changed")
    return {"bytes":n,"sha256":h.hexdigest()}

def bounded_command(args,output,limit,timeout):
    """Concurrent drain, bounded file output, deadline and no shell/stdin."""
    errors=[];diagnostics=bytearray();stop=threading.Event()
    with P(output).open("xb") as dest:
        with subprocess.Popen(args,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE) as proc:
            def drain(stream,consumer,cap):
                count=0
                try:
                    while chunk:=stream.read(65536):
                        count+=len(chunk)
                        if count>cap:raise ValueError("Archive reader output exceeds limit")
                        consumer(chunk)
                except Exception as e:
                    errors.append(e);stop.set()
            threads=[threading.Thread(target=drain,args=(proc.stdout,dest.write,limit),daemon=True),
                     threading.Thread(target=drain,args=(proc.stderr,diagnostics.extend,65536),daemon=True)]
            for t in threads:t.start()
            end=time.monotonic()+timeout
            while proc.poll() is None:
                if stop.wait(.02) or time.monotonic()>=end:
                    proc.kill()
                    if not errors:errors.append(ValueError("Archive reader timed out"))
                    break
            proc.wait()
            for t in threads:t.join(timeout=2)
            require(not any(t.is_alive() for t in threads),"Archive reader pipe did not close")
            if errors:raise errors[0]
            require(proc.returncode==0,"Archive reader failed (exit "+str(proc.returncode)+"): "+diagnostics.decode("utf-8","replace")[:500])
            # No partial stdout is accepted on a warning or any nonzero exit.
            require(not diagnostics.strip(),"Archive reader emitted diagnostics")
    return P(output).stat().st_size

def member_path(path):
    require(isinstance(path,str) and len(path)<=4096 and not any(ord(c)<32 or ord(c)==127 for c in path),
            "Invalid archive member path")
    name=path.replace("\\","/")
    parts=name.split("/")
    require(all(x and x not in (".","..") and not x.endswith((" ",".")) and
                not any(c in x for c in ':*?"<>|') and
                not re.match(r"^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)",x,re.I)
                for x in parts),"Unsafe archive member path: "+path)
    return name

def parse_listing(raw):
    """Parse one restricted 7-Zip technical listing (-slt)."""
    text=raw.decode("utf-8-sig",errors="strict").replace("\r\n","\n")
    require("\r" not in text and "\x00" not in text,"Invalid archive listing")
    sections=text.split("\n----------\n")
    require(len(sections)==2,"Missing or ambiguous technical listing boundary")
    # Archive type is recorded by the reader, not inferred from extension.
    header=sections[0];types=re.findall(r"^Type = ([A-Za-z0-9_-]+)$",header,re.M)
    require(len(types)==1,"Missing or ambiguous archive type")
    entries={};seen=set()
    for block in sections[1].strip().split("\n\n"):
        fields={}
        for line in block.splitlines():
            if not line:continue
            key,sep,value=line.partition(" = ")
            require(sep and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 _-]*",key) and key not in fields,
                    "Malformed or duplicate technical listing property")
            fields[key]=value
        if not fields:continue
        path=fields.get("Path")
        name=member_path(path);folded=name.lower()
        require(folded not in seen and len(entries)<MAX_ENTRIES,"Duplicate/colliding archive member: "+name)
        seen.add(folded)
        attrs=fields.get("Attributes","")
        unix=re.search(r"(?:^|\s)([dlbcpst-][rwxstST-]{9})(?:\s|$)",attrs+" "+fields.get("Mode",""))
        mode=unix.group(1)[0] if unix else None
        folder=fields.get("Folder")
        require(folder in (None,"+","-") and fields.get("Encrypted","-") in ("+","-"),"Invalid member flags")
        directory=folder=="+" or attrs.startswith("D") or mode=="d"
        linked=bool(fields.get("Symbolic Link") or fields.get("Hard Link") or
                    fields.get("Alternate Stream")== "+" or any("reparse" in k.lower() and v not in ("","-") for k,v in fields.items()) or mode in ("l","b","c","p","s","t"))
        size=fields.get("Size","")
        require(size=="" or re.fullmatch(r"[0-9]{1,13}",size),"Invalid listed size")
        entries[name]={"selector":path,"bytes":int(size) if size else None,
                       "directory":directory,"linked":linked,"encrypted":fields.get("Encrypted")=="+"}
    require(entries,"Empty archive listing")
    return types[0],entries

def regular_member(entries,name,limit):
    e=entries[name]
    require(not e["directory"] and not e["linked"] and not e["encrypted"]
            and type(e["bytes"]) is int and 0<e["bytes"]<=limit,"Unsupported archive member: "+name)
    # Detect explicit non-directory ancestors including links. Case
    # aliases cannot be silently resolved by a case-insensitive reader.
    byfold={p.lower():p for p in entries}
    parts=name.split("/")
    for i in range(1,len(parts)):
        prefix="/".join(parts[:i]);actual=byfold.get(prefix.lower())
        if actual is not None:
            e2=entries[actual];require(actual==prefix and e2["directory"] and not e2["linked"] and not e2["encrypted"],
                                       "Non-directory or aliased archive ancestor: "+prefix)
    return e

class Reader:
    def __init__(self,executable,sha256,*,timeout=180):
        self.path=P(executable).absolute()
        if not self.path.is_file():raise Blocked("Trusted 7-Zip executable unavailable")
        require(isinstance(sha256,str) and HEX.fullmatch(sha256),"Trusted reader SHA256 required")
        self.identity=record(self.path,256*1024*1024)
        require(self.identity["sha256"]==sha256,"Reader executable SHA256 mismatch")
        require(type(timeout) is int and 1<=timeout<=600,"Invalid reader timeout")
        self.timeout=timeout
    def run(self,args,out,limit):
        require(record(self.path,256*1024*1024)==self.identity,"Reader executable changed")
        # -spd: no wildcard interpretation. -scsUTF-8 is not necessary
        # because no @listfiles are used. Stop option parsing with --.
        return bounded_command([str(self.path),*args],out,limit,self.timeout)
    def listing(self,path,kind,tmp):
        out=tmp/"listing.txt"
        out.unlink(missing_ok=True)
        self.run(["l","-slt","-sccUTF-8","-bd","-bsp0","-t"+kind,"-pWINFISH_NO_PASSWORD","--",str(P(path).absolute())],out,MAX_LIST)
        actual,entries=parse_listing(out.read_bytes())
        require(actual.lower()==kind.lower(),"Archive type differs from requested decoder")
        return entries
    def extract(self,path,kind,entries,name,out,limit):
        e=regular_member(entries,name,limit)
        # Always use an exact listed member selector, never a glob, an
        # @listfile, or an archive-derived output filesystem path.
        require(not e["selector"].startswith(("@","-")),"Unsafe archive selector")
        n=self.run(["x","-so","-spd","-y","-bd","-bso0","-bse2","-bsp0","-t"+kind,
                    "-pWINFISH_NO_PASSWORD","--",str(P(path).absolute()),e["selector"]],out,e["bytes"])
        require(n==e["bytes"],"Extracted member length mismatch: "+name)
        return record(out,limit)

def appimage_extent(path):
    """64-bit little-endian type-2 ELF + SquashFS v4, x64 or arm64.

    The runtime's offset is max(section-table end, last section end).
    Reject a different maximum file-backed section/segment end rather
    than searching for arbitrary hsqs magic in executable bytes.
    """
    size=P(path).stat().st_size
    with P(path).open("rb") as f:
        head=f.read(64)
        require(len(head)==64 and head[:7]==b"\x7fELF\x02\x01\x01" and head[8:11]==b"AI\x02",
                "Not a supported type-2 AppImage ELF")
        eh=struct.unpack_from("<HHIQQQIHHHHHH",head,16)
        machine=eh[1];phoff,shoff=eh[4:6];ehsize,phentsize,phnum,shentsize,shnum=eh[7:12]
        require(machine in (62,183) and ehsize==64 and shentsize==64 and 0<shnum<=65534
                and 64<=shoff<=size and shoff+shentsize*shnum<=size,
                "Unsupported or invalid AppImage ELF section table")
        f.seek(shoff);sections=[struct.unpack("<IIQQQQIIQQ",f.read(64)) for _ in range(shnum)]
        last=sections[-1];offset=max(shoff+shentsize*shnum,last[4]+last[5])
        for section in sections:
            if section[1]!=8:require(section[4]+section[5]<=offset,"AppImage runtime section crosses filesystem boundary")
        require(phnum<65535 and (phnum==0 or phentsize==56 and 64<=phoff and phoff+phentsize*phnum<=offset),
                "Invalid AppImage ELF segment table")
        if phnum:
            f.seek(phoff)
            for _ in range(phnum):
                seg=struct.unpack("<IIQQQQQQ",f.read(56))
                require(seg[2]+seg[5]<=offset,"AppImage segment crosses filesystem boundary")
        require(offset+96<=size,"Missing AppImage filesystem")
        f.seek(offset);superblock=f.read(96)
        require(superblock[:4]==b"hsqs" and struct.unpack_from("<HH",superblock,28)==(4,0),
                "Missing SquashFS v4 at computed AppImage offset")
        used=struct.unpack_from("<Q",superblock,40)[0]
        require(96<=used<=MAX_NESTED and offset+used<=size,"Invalid SquashFS extent")
        # AppImage filesystem may be padded to a 4 KiB boundary. Reject
        # unaccounted appended bytes and nonzero padding.
        padding=size-offset-used
        require(0<=padding<=4095,"Unexpected AppImage trailing bytes")
        f.seek(offset+used);require(not any(f.read()),"Nonzero AppImage trailing bytes")
    return offset,used,machine

def copy_extent(path,out,offset,size):
    with P(path).open("rb") as f,P(out).open("xb") as dest:
        f.seek(offset);remaining=size
        while remaining:
            chunk=f.read(min(remaining,1024*1024));require(chunk,"Truncated container extent")
            dest.write(chunk);remaining-=len(chunk)

def choose_asar(entries,kind):
    require(not any("app.asar.unpacked" in p.lower().split("/") for p in entries),"External ASAR content in container")
    matches=[p for p in entries if p.split("/")[-1].lower()=="app.asar"]
    require(len(matches)==1,"Expected exactly one container ASAR")
    name=matches[0];parts=name.split("/")
    if kind=="HFS":
        require(len(parts)>=4 and parts[-4].endswith(".app") and parts[-3:]==["Contents","Resources","app.asar"],
                "Unexpected DMG ASAR location")
    else:require(parts[-2:]==["resources","app.asar"],"Unexpected desktop ASAR location")
    regular_member(entries,name,MAX_ASAR);return name

def crosscheck_7z(path,expected,library,library_sha,tmp,timeout=180):
    """Separate bounded process; no package member written to disk."""
    out=P(tmp)/"independent-7z.json"
    bounded_command([sys.executable,"-S","-B",str(P(__file__).with_name("verify-nested-7z.py")),
                     str(path),"--library",str(library),"--library-sha256",library_sha,
                     "--asar-bytes",str(expected["bytes"]),"--asar-sha256",expected["sha256"]],out,1024*1024,timeout)
    report=json.loads(out.read_bytes())
    require(report.get("status")=="passed" and report.get("format")=="7z"
            and report.get("archive")==record(path,MAX_NESTED) and report.get("asar")==expected
            and report.get("library")==record(library,256*1024*1024)
            and report["library"]["sha256"]==library_sha,"Independent nested 7z report mismatch")
    return report

def verify_container(path,expected,reader,target,*,nested_7z=None):
    path=P(path).absolute();outer=record(path);suffix=path.suffix.lower()
    require(isinstance(expected,dict) and type(expected.get("bytes")) is int and 0<expected["bytes"]<=MAX_ASAR
            and isinstance(expected.get("sha256"),str) and HEX.fullmatch(expected["sha256"]),"Invalid expected ASAR identity")
    require(nested_7z is None or suffix==".exe","Independent nested 7z check is Windows-only")
    chain=[]
    with tempfile.TemporaryDirectory(prefix="winfish-native-container-") as name:
        tmp=P(name);inner=path
        if suffix==".exe":
            require(target=="windows","EXE target mismatch")
            with path.open("rb") as f:require(f.read(2)==b"MZ","Not a Windows executable container")
            entries=reader.listing(path,"Nsis",tmp)
            # Strict current x64 portable nested package, not all NSIS.
            candidates=[p for p in entries if re.fullmatch(r"(?:\$PLUGINSDIR/)?app-64\.7z",p)]
            require(len(candidates)==1,"Expected unique x64 NSIS app-64.7z")
            member=candidates[0];inner=tmp/"application.7z"
            item=reader.extract(path,"Nsis",entries,member,inner,MAX_NESTED)
            with inner.open("rb") as f:require(f.read(6)==b"7z\xbc\xaf\x27\x1c","Invalid nested 7z archive")
            chain.append({"format":"Nsis","member":member,"record":item});kind="7z"
        elif suffix==".appimage":
            require(target in ("linux-x64","linux-arm64"),"AppImage target mismatch")
            offset,size,machine=appimage_extent(path)
            require(machine==(62 if target=="linux-x64" else 183),"AppImage architecture mismatch")
            inner=tmp/"filesystem.squashfs";copy_extent(path,inner,offset,size)
            chain.append({"format":"AppImage-type2","offset":offset,"record":record(inner,MAX_NESTED)});kind="SquashFS"
        elif suffix==".dmg":
            require(target in ("macos-x64","macos-arm64"),"DMG target mismatch")
            with path.open("rb") as f:
                require(outer["bytes"]>=512,"Truncated DMG");f.seek(-512,os.SEEK_END)
                require(f.read(4)==b"koly","Unsupported DMG trailer")
            entries=reader.listing(path,"Dmg",tmp)
            # HFS images only; APFS or multiple candidate partitions
            # require a separately reviewed decoder contract.
            candidates=[p for p in entries if p.lower().endswith((".hfs",".hfsx"))]
            require(len(candidates)==1,"Expected exactly one HFS DMG partition")
            member=candidates[0];inner=tmp/"volume.hfs"
            item=reader.extract(path,"Dmg",entries,member,inner,MAX_NESTED)
            with inner.open("rb") as f:
                f.seek(1024);require(f.read(2) in (b"H+",b"HX"),"Unsupported HFS partition")
            chain.append({"format":"Dmg","member":member,"record":item});kind="HFS"
        else:raise ValueError("Unsupported native container format")
        entries=reader.listing(inner,kind,tmp);member=choose_asar(entries,kind)
        require(entries[member]["bytes"]==expected["bytes"],"Embedded ASAR size mismatch")
        extracted=reader.extract(inner,kind,entries,member,tmp/"app.asar",MAX_ASAR)
        require(extracted==expected,"Embedded ASAR SHA256 mismatch")
        if nested_7z is not None:
            independent=crosscheck_7z(inner,expected,*nested_7z,tmp,reader.timeout)
            require(independent.get("member")==member and independent["archive"]==chain[0]["record"],
                    "Independent nested 7z member or archive mismatch")
            chain[0]["independent7z"]=independent
        chain.append({"format":kind,"member":member,"record":extracted})
    require(record(path)==outer,"Native container changed during verification")
    require(record(reader.path,256*1024*1024)==reader.identity,"Reader executable changed")
    return {"artifact":outer,"member":member,"embeddedAsarVerified":True,
            "reader":reader.identity,"containerChain":chain}
