import json,urllib.request as u,rasterio,numpy as np,sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from frame import *
from scipy.ndimage import map_coordinates
from concurrent.futures import ThreadPoolExecutor
req=u.Request('https://planetarycomputer.microsoft.com/api/stac/v1/search',json.dumps({"collections":["naip"],"ids":["tn_m_3508562_sw_16_030_20250830","tn_m_3408506_nw_16_030_20250830","tn_m_3508562_sw_16_060_20181121_20190315","tn_m_3408506_nw_16_060_20181121_20190201"]}).encode(),{'content-type':'application/json'})
F=json.load(u.urlopen(req))['features']
tok=json.load(u.urlopen('https://planetarycomputer.microsoft.com/api/sas/v1/token/naip'))['token']
def go(year,step):
    A,C=np.meshgrid(np.arange(16300,13700,-step),np.arange(1000,2600,step),indexing='ij')
    X,Y=ac2utm(A,C); out=np.zeros(A.shape+(4,),'u1')
    for f in F:
        if year not in f['id'].split('_',6)[-1] and year not in f['id']: continue
        d=rasterio.open('/vsicurl/'+f['assets']['image']['href']+'?'+tok)
        w=rasterio.windows.from_bounds(X.min()-2,max(Y.min()-2,d.bounds.bottom),X.max()+2,min(Y.max()+2,d.bounds.top),d.transform).round_offsets().round_lengths()
        im=d.read(window=w); t=d.window_transform(w)
        r=(Y-t.f)/t.e-.5;k=(X-t.c)/t.a-.5; ok=(r>=0)&(r<im.shape[1]-1)&(k>=0)&(k<im.shape[2]-1)&(out.sum(-1)==0)
        for b in range(4): out[...,b][ok]=map_coordinates(im[b],[r[ok],k[ok]],order=1)
    np.save(f'dl/naip{year}.npy',out); print(year,out.shape,(out.sum(-1)==0).mean())
with ThreadPoolExecutor(2) as p: list(p.map(lambda q:go(*q),[('2025',.5),('2018',.5)]))
