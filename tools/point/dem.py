import sys,os,numpy as np,rasterio
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from frame import *
from scipy.ndimage import map_coordinates
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR")
A,C=np.meshgrid(np.arange(13700,16300)+.5,np.arange(1000,2900)+.5,indexing='ij');X,Y=ac2utm(A,C);out=np.full(A.shape,np.nan,'f4')
for tx in (64,65):
  d=rasterio.open(f'/vsicurl/https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/TN_HamiltonCounty_B25/TIFF/USGS_1M_16_x{tx}y388_TN_HamiltonCounty_B25.tif')
  m=(X//1e4==tx)
  w=rasterio.windows.from_bounds(X[m].min()-3,Y[m].min()-3,X[m].max()+3,Y[m].max()+3,d.transform).round_offsets().round_lengths()
  g=d.read(1,window=w,boundless=True,fill_value=d.nodata).astype('f4');t=d.window_transform(w);g[g<-1000]=np.nan
  out[m]=map_coordinates(g,[(Y[m]-t.f)/t.e-.5,(X[m]-t.c)/t.a-.5],order=1,mode='nearest')
np.save('dl/dem.npy',out);print('dem',np.isnan(out).mean(),np.nanmin(out),np.nanmax(out))
