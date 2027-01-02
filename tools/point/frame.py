import math,numpy as np
from pyproj import Transformer
LAT0,LON0=34.89604,-85.44618
T=Transformer.from_crs(4326,26916,always_xy=True)
def ll2ac(lon,lat):
    n=(lat-LAT0)*111132.0; e=(lon-LON0)*(111320*math.cos(math.radians(LAT0)))
    return e*.5+n*math.cos(math.pi/6), e*math.cos(math.pi/6)-n*.5
def ac2ll(a,c):
    e=a*.5+c*math.cos(math.pi/6); n=a*math.cos(math.pi/6)-c*.5
    return LON0+e/(111320*math.cos(math.radians(LAT0))), LAT0+n/111132.0
def ac2utm(a,c): return T.transform(*ac2ll(a,c))
