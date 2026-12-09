import ctypes as C, ctypes.util, struct, zlib, sys
x=C.CDLL(ctypes.util.find_library("X11"))
def bind(name, result, *args):
    f=getattr(x,name)
    f.argtypes=args
    f.restype=result
    return f
ptr=C.c_void_p
display=bind("XOpenDisplay",ptr,C.c_char_p)(None)
root=bind("XDefaultRootWindow",C.c_ulong,ptr)(display)
im=bind("XGetImage",ptr,ptr,C.c_ulong,C.c_int,C.c_int,C.c_uint,C.c_uint,C.c_ulong,C.c_int)(display,root,0,0,1280,900,0xffffffff,2)
pixel=bind("XGetPixel",C.c_ulong,ptr,C.c_int,C.c_int)
data=b''.join(b'\0'+b''.join((pixel(im,xx,yy)&0xffffff).to_bytes(3,'big') for xx in range(0,1280,2)) for yy in range(0,900,2))
def chunk(name,data): return struct.pack('>I',len(data))+name+data+struct.pack('>I',zlib.crc32(name+data))
sys.stdout.buffer.write(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',640,450,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(data))+chunk(b'IEND',b''))
