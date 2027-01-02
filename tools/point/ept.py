# EPT points of TN_27County_blk4_2015 inside a box of the game's frame -> npz (a, c, z, class, intensity, return no)
import json,urllib.request as u,sys,io,laspy,numpy as np,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from frame import *
from concurrent.futures import ThreadPoolExecutor,ProcessPoolExecutor
R='https://s3-us-west-2.amazonaws.com/usgs-lidar-public/USGS_LPC_TN_27County_blk4_2015_LAS_2018/'
A0,A1,C0,C1=13700,16300,1000,2600
get=lambda p:u.urlopen(R+p,timeout=60).read()
back=Transformer.from_crs(3857,4326,always_xy=True)
M=Transformer.from_crs(4326,3857,always_xy=True)
xs,ys=M.transform(*ac2ll(np.array([A0,A0,A1,A1]),np.array([C0,C1,C0,C1])))
BX=(xs.min(),ys.min(),xs.max(),ys.max())
def one(k):
    l=laspy.read(io.BytesIO(get(f'ept-data/{k}.laz')))
    a,c=ll2ac(*back.transform(np.array(l.x),np.array(l.y)))
    m=(a>A0)&(a<A1)&(c>C0)&(c<C1)
    return np.stack([a[m],c[m],np.array(l.z)[m]],1).astype('f4'),np.stack([np.array(l.classification)[m],np.array(l.return_number)[m],np.array(l.number_of_returns)[m]],1).astype('u1'),np.array(l.intensity)[m]
if __name__=='__main__':
    t=time.time();e=json.loads(get('ept.json'));b=e['bounds'];print(e['span'],e['points'],[s['name'] for s in e['schema']],flush=True)
    H={};todo=['0-0-0-0']
    def hit(k):
        d,x,y,z=map(int,k.split('-'));s=(b[3]-b[0])/2**d;x0=b[0]+x*s;y0=b[1]+y*s
        return x0<BX[2] and x0+s>BX[0] and y0<BX[3] and y0+s>BX[1]
    with ThreadPoolExecutor(16) as p:
        while todo:
            n=[]
            for r in p.map(lambda k:json.loads(get(f'ept-hierarchy/{k}.json')),todo):
                for k,v in r.items():
                    if not hit(k): continue
                    if v==-1: n.append(k)
                    elif v>0: H[k]=v
            todo=n
    print(len(H),sum(H.values()),time.time()-t,flush=True)
    with ProcessPoolExecutor(8) as p: o=list(p.map(one,H,chunksize=4))
    np.savez('dl/pts.npz',p=np.concatenate([q[0] for q in o]),k=np.concatenate([q[1] for q in o]),i=np.concatenate([q[2] for q in o]));print(sum(len(q[0]) for q in o),time.time()-t)
