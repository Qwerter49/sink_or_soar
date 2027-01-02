import os,sys,json,pickle
from urllib.parse import urlparse
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely.wkb
more={}
proxy=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')
if proxy:
    p=urlparse(proxy); more['proxy_options']={k:v for k,v in dict(scheme=p.scheme,host=p.hostname,port=p.port,username=p.username,password=p.password).items() if v}
if os.environ.get('SSL_CERT_FILE'): more['tls_ca_file_path']=os.environ['SSL_CERT_FILE']
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',**more)
b=lambda k:pc.field('bbox',k)
W,S,E,N=-85.375,34.972,-85.325,35.022
for th,ty in [('buildings','building'),('buildings','building_part'),('transportation','segment'),('base','infrastructure'),('base','land_use'),('base','land'),('base','water'),('places','place')]:
    t=ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={ty}',filesystem=s3,format='parquet').to_table(filter=(b('xmin')<E)&(b('xmax')>W)&(b('ymin')<N)&(b('ymax')>S))
    r=t.to_pylist(); pickle.dump(r,open(f'dl/{ty}.pkl','wb')); print(ty,len(r),flush=True)
