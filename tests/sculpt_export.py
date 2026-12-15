# Set PAK to the stock WindowsNoEditor PAK and run with Python 3.11+.
from pathlib import Path
import sys,os,math,json
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'Desktop'))
from playable_pak import *
from build_stock_tiles import read_tile
import base64
grid=[round(200*max(0,1-((x-15)**2+(y-30)**2)/64)**2)-round(100*max(0,1-((x-32)**2+(y-18)**2)/25)**2) for y in range(61) for x in range(46)]
p=dict(schema='uts-poi',version=1,name='Hill test',plane=dict(width=45,depth=60),objects=[dict(id='hill-marker',asset='/Game/PolygonWestern/Meshes/Props/SM_Prop_Bush_01.SM_Prop_Bush_01',x=-7.5,y=0,z=2,yaw=0,scale=1)],sculpt=grid)
testdir=tempfile.TemporaryDirectory()
output=Path(testdir.name)/OUTPUT
print(build_playable_pak(Path(os.environ['PAK']),[p],output))
import playable_pak
stem=CONTENT+'_MAPS/_PLACES/PLACE_23'
playable_pak.CONTROLLER_FILES={stem+'.umap',stem+'.uexp'}
_,files=mod_index(output)
c=CookedBlueprint(files[stem+'.umap'],files[stem+'.uexp'])
tile=read_tile(c,stem+'.umap',None,None,True)
z=struct.unpack('<2806h',base64.b64decode(tile['heights']))
print(tile['zRange'],max(abs(a-b) for a,b in zip(z,grid)))
assert list(z)==grid

rows=list(exports(c))
checked=0
for r in rows:
 if r[3]>=0 or c.imports[-r[3]-1] not in ('LandscapeComponent','LandscapeHeightfieldCollisionComponent'):continue
 b=payload_at(c,r[0])
 pr,end=property_list(c,b)
 def prop(k):return unpack("i",b,pr[k].value)[0] if k in pr else 0
 x,y=prop('SectionBaseX'),prop('SectionBaseY')
 expected=[round(grid[(y+j)*46+x+i]*1.28) for j in range(16) for i in range(16)]
 if 'HeightmapTexture' in pr:
  t=payload_at(c,prop('HeightmapTexture'))
  pos=property_list(c,t)[1]+96
  assert [int.from_bytes(t[o+1:o+3],'little')-32768 for o in range(pos,pos+1024,4)]==expected
  assert [v-32768 for v in unpack("256H",b,end+36)]==expected
 else:
  h=b.index(b'NXS\x01HFHF')
  assert [unpack('h',b,h+86+4*((15-i)*16+j))[0] for j in range(16) for i in range(16)]==expected
  assert unpack('ff',b,h+78)==(min(expected),max(expected))
 checked+=1
assert checked==24
print("All 12 render and 12 collision sections verified, including shared borders.")


testdir.cleanup()

