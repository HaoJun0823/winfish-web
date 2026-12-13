#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Independent real libarchive decoder for the Windows nested 7z payload.

Read-only. Does not execute or decode the outer NSIS EXE. The explicitly
pinned library and its dynamic dependencies must be trusted. Run in a
separate bounded process when checking a native container.
"""
import argparse,ctypes as C,hashlib,json,pathlib,sys
from native_container import record,require,member_path,regular_member,choose_asar,HEX,MAX_ASAR,MAX_NESTED,MAX_ENTRIES,Blocked
P=pathlib.Path
MAX_EXPANDED=2*1024*1024*1024
FORMAT_7ZIP=0xE0000

def bind(lib,name,result,*args):
    f=getattr(lib,name);f.restype=result;f.argtypes=list(args);return f

def decode(path,expected,library,library_sha):
    path=P(path);library=P(library).absolute()
    require(isinstance(expected,dict) and type(expected.get("bytes")) is int and 0<expected["bytes"]<=MAX_ASAR
            and isinstance(expected.get("sha256"),str) and HEX.fullmatch(expected["sha256"]),"Invalid expected ASAR identity")
    if not library.is_file():raise Blocked("Trusted libarchive library unavailable")
    require(isinstance(library_sha,str) and HEX.fullmatch(library_sha),"Trusted libarchive SHA256 required")
    lib_record=record(library,256*1024*1024)
    require(lib_record["sha256"]==library_sha,"Libarchive library SHA256 mismatch")
    before=record(path,MAX_NESTED)
    # Check the real archive magic before invoking its dedicated decoder.
    with path.open("rb") as f:require(f.read(6)==b"7z\xbc\xaf\x27\x1c","Invalid nested 7z signature")
    lib=C.CDLL(str(library))
    ptr=C.c_void_p;ip=C.c_int;ss=C.c_ssize_t;strp=C.c_char_p
    new=bind(lib,"archive_read_new",ptr)
    support=bind(lib,"archive_read_support_format_7zip",ip,ptr)
    opening=bind(lib,"archive_read_open_fd",ip,ptr,ip,C.c_size_t)
    next_header=bind(lib,"archive_read_next_header",ip,ptr,C.POINTER(ptr))
    read=bind(lib,"archive_read_data",ss,ptr,ptr,C.c_size_t)
    close=bind(lib,"archive_read_close",ip,ptr)
    free=bind(lib,"archive_read_free",ip,ptr)
    error=bind(lib,"archive_error_string",strp,ptr)
    fmt=bind(lib,"archive_format",ip,ptr)
    version=bind(lib,"archive_version_string",strp)().decode("ascii")
    encrypted=bind(lib,"archive_entry_is_encrypted",ip,ptr)
    pathname=bind(lib,"archive_entry_pathname_utf8",strp,ptr)
    filetype=bind(lib,"archive_entry_filetype",C.c_uint,ptr)
    size_set=bind(lib,"archive_entry_size_is_set",ip,ptr)
    size=bind(lib,"archive_entry_size",C.c_int64,ptr)
    symlink=bind(lib,"archive_entry_symlink",strp,ptr)
    hardlink=bind(lib,"archive_entry_hardlink",strp,ptr)
    has_encrypted=bind(lib,"archive_read_has_encrypted_entries",ip,ptr)
    a=new();require(bool(a),"Could not allocate archive reader")
    entries={};seen=set();expanded=0;hashes={};buffer=C.create_string_buffer(1024*1024)
    def ok(status,label):
        require(status==0,label+": "+(error(a) or b"").decode("utf-8","replace")[:500])
    try:
        ok(support(a),"Enable 7z decoder")
        with path.open("rb") as f:
            ok(opening(a,f.fileno(),65536),"Open 7z")
            while True:
                e=ptr();status=next_header(a,C.byref(e))
                if status==1:break
                ok(status,"Read 7z header")
                require(fmt(a)==FORMAT_7ZIP,"Unexpected libarchive format")
                require(len(entries)<MAX_ENTRIES and not encrypted(e) and symlink(e) is None and hardlink(e) is None,
                        "Linked, encrypted or excessive 7z entries")
                typ=filetype(e);directory=typ==0o040000
                require(directory or typ==0o100000,"Nonregular 7z member")
                name_raw=pathname(e);require(name_raw is not None,"Missing UTF-8 7z path")
                name=name_raw.decode("utf-8",errors="strict")
                if directory:name=name.removesuffix("/")
                name=member_path(name);fold=name.lower()
                require(fold not in seen,"Duplicate/colliding 7z path: "+name);seen.add(fold)
                require(size_set(e),"Unknown 7z member size")
                length=size(e)
                require(0<=length<=MAX_EXPANDED-expanded and (not directory or length==0),"Expanded 7z size exceeds limit")
                expanded+=length
                candidate=name.split("/")[-1].lower()=="app.asar"
                if candidate:require(length<=MAX_ASAR,"Embedded ASAR exceeds limit")
                h=hashlib.sha256() if candidate else None;n=0
                # Consume every member to EOF, not only the selected ASAR.
                # Libarchive CRC/decoder failures therefore fail the gate.
                while True:
                    count=read(a,buffer,len(buffer))
                    require(count>=0,"Read 7z data: "+(error(a) or b"").decode("utf-8","replace")[:500])
                    if count==0:break
                    n+=count;require(n<=length,"Expanded 7z member exceeds declared size")
                    if h is not None:h.update(memoryview(buffer)[:count])
                require(n==length,"Truncated 7z member: "+name)
                entries[name]={"selector":name,"bytes":length,"directory":directory,"linked":False,"encrypted":False}
                if h is not None:hashes[name]={"bytes":n,"sha256":h.hexdigest()}
            require(fmt(a)==FORMAT_7ZIP and has_encrypted(a)<=0,"Invalid or encrypted 7z archive")
            ok(close(a),"Close 7z")
    finally:free(a)
    member=choose_asar(entries,"7z");require(hashes[member]==expected,"Independent embedded ASAR identity mismatch")
    require(record(path,MAX_NESTED)==before,"Nested 7z changed during verification")
    require(record(library,256*1024*1024)==lib_record,"Libarchive library changed during verification")
    return {"status":"passed","format":"7z","archive":before,"library":lib_record,"libarchiveVersion":version,
            "member":member,"asar":hashes[member],"entries":len(entries),"expandedBytes":expanded,
            "scope":"Real independent nested 7z decode; not NSIS, native runtime, or signature verification"}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("archive",type=P)
    p.add_argument("--library",type=P,required=True);p.add_argument("--library-sha256",required=True)
    p.add_argument("--asar-bytes",type=int,required=True);p.add_argument("--asar-sha256",required=True)
    a=p.parse_args()
    try:result=decode(a.archive,{"bytes":a.asar_bytes,"sha256":a.asar_sha256},a.library,a.library_sha256);code=0
    except (OSError,ValueError,AttributeError) as e:
        code=2 if isinstance(e,Blocked) else 1
        result={"status":"blocked" if code==2 else "failed","error":str(e)}
    print(json.dumps(result,ensure_ascii=False,indent=2));return code
if __name__=="__main__":raise SystemExit(main())
