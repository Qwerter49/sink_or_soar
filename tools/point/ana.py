import numpy as np,sys,pickle,shapely,shapely.wkb
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from frame import *
from PIL import Image
Z=np.load('dl/pts.npz');p=Z['p'];k=Z['k'];dem=np.load('dl/dem.npy')
print('classes',dict(zip(*map(list,np.unique(k[:,0],return_counts=True)))))
i=(p[:,0]-13700).astype(int).clip(0,2599);j=(p[:,1]-1000).astype(int).clip(0,1599)
h=p[:,2]-dem[i,j]; g=k[:,0]==2
print('2015 ground minus 2025 dem: median',np.median(h[g]),'p5/95',np.percentile(h[g],[5,95]))
ok=(h<60)&(h>-3)&(k[:,0]!=7)&(k[:,0]!=18)
ds=np.zeros(dem.shape,'f4');np.maximum.at(ds,(i[ok],j[ok]),h[ok]);np.save('dl/hag.npy',ds)
# monument
m=(abs(p[:,0]-15727)<25)&(abs(p[:,1]-1680)<25);q=p[m];hm=h[m]
top=q[hm>17];print('mon pts>17m',len(top),top.mean(0) if len(top) else '',hm.max())
if len(top):
  cx,cy=np.median(q[(hm>22)][:,0]),np.median(q[(hm>22)][:,1]);r=np.hypot(q[:,0]-cx,q[:,1]-cy);print('centre',cx,cy,'ground',dem[int(cx)-13700,int(cy)-1000])
  for lo in range(0,32,2):
    s=(hm>=lo)&(hm<lo+2)&(r<14); print(lo,s.sum(),np.round(np.percentile(r[s],[10,50,90]),1) if s.any() else '')
# rim relief image
gy,gx=np.gradient(dem);sh=np.clip((1+ (gx*.6+gy*.6))/np.sqrt(1+gx**2+gy**2)*110+40,0,255)
Image.fromarray(sh[1700:2400,400:1000][::-1].astype('u1')).resize((1200,1400)).save('relief.png')
Image.fromarray((ds[1700:2400,400:1000][::-1]*8).clip(0,255).astype('u1')).resize((1200,1400)).save('hag.png')
# building heights + roofs
n=0;res=[]
for o in pickle.load(open('dl/building.pkl','rb')):
    s=shapely.wkb.loads(o['geometry']);a,c=ll2ac(*np.array(s.exterior.coords if s.geom_type=='Polygon' else s.geoms[0].exterior.coords).T[:2])
    if a.min()<13705 or a.max()>16295 or c.min()<1005 or c.max()>2595: continue
    P=shapely.Polygon(np.c_[a,c]);b=P.buffer(-1)
    if b.is_empty: continue
    a0,a1,c0,c1=int(a.min()),int(a.max())+1,int(c.min()),int(c.max())+1
    A,C=np.meshgrid(np.arange(a0,a1)+.5,np.arange(c0,c1)+.5,indexing='ij');M=shapely.contains_xy(b,A,C)
    v=ds[a0-13700:a1-13700,c0-1000:c1-1000][M]
    if len(v): res.append((a.mean(),c.mean(),P.area,np.percentile(v,20),np.percentile(v,50),np.percentile(v,90),o['height'] or 0,o['sources'][0]['dataset'][:3]))
r=np.array([x[:7] for x in res]);print(len(r),'buildings; area med',np.median(r[:,2]),'real p50 h',np.percentile(r[:,4],[10,50,90]),'overture h',np.percentile(r[:,6][r[:,6]>0],[10,50,90]))
up=(r[:,1]<2250)&(r[:,0]<15660);print('on the mountain top',up.sum())
for o in pickle.load(open('dl/segment.pkl','rb')):
    s=shapely.wkb.loads(o['geometry']);a,c=ll2ac(*np.array(s.coords).T[:2])
    if ((a>15500)&(a<16150)&(c>1400)&(c<1900)).any(): print(o['class'],(o.get('names')or{}).get('primary'),[x.get('value') for x in (o.get('road_surface')or[])],len(a),round(a.mean()),round(c.mean()))
