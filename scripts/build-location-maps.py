"""Build small, static SVG access maps from the archived OpenStreetMap geometry."""
from pathlib import Path
import json, math, heapq, html
ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'evidence/location-maps-20261014'
OUT = ROOT / 'public/maps'
OUT.mkdir(exist_ok=True)
BLUE = '#2354da'
W, H = 800, 640
CONFIG = {
 'borova': {'bounds':(16.149,49.7310,16.178,49.7460), 'pin':(49.7338689,16.1665389), 'start':(49.74189,16.16437), 'title':'Borová 60'},
 'policka': {'bounds':(16.250,49.7108,16.274,49.7232), 'pin':(49.7196994,16.2602958), 'start':(49.71583,16.2577), 'title':'Polička 1500'},
}
for name,c in CONFIG.items():
 els=json.loads((DATA/f'{name}-osm.json').read_text())['elements']
 west,south,east,north=c['bounds']
 def xy(n): return ((n['lon']-west)/(east-west)*W,(north-n['lat'])/(north-south)*H)
 def path(g,closed=False): return 'M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in map(xy,g))+(' Z' if closed else '')
 def visible(g): return any(-150<x<W+150 and -150<y<H+150 for x,y in map(xy,g))
 def dist(a,b): return math.hypot((a['lat']-b['lat'])*111000,(a['lon']-b['lon'])*72000)
 roads=[e for e in els if e['tags'].get('highway') in ['primary','secondary','tertiary','residential','unclassified','service','living_street']]
 nodes={nid:n for e in roads for nid,n in zip(e['nodes'],e['geometry'])}
 graph={nid:[] for nid in nodes}
 for e in roads:
  if e['tags'].get('access')=='private':continue
  for a,b in zip(e['nodes'],e['nodes'][1:]):
   w=dist(nodes[a],nodes[b]);graph[a].append((b,w));graph[b].append((a,w))
 startpoint=dict(zip(['lat','lon'],c['start']));pin=dict(zip(['lat','lon'],c['pin']))
 start=min((n for e in roads if e['tags'].get('highway')=='primary' for n in e['nodes']),key=lambda n:dist(nodes[n],startpoint))
 d={start:0};prev={};queue=[(0,start)]
 while queue:
  cost,a=heapq.heappop(queue)
  if cost!=d[a]:continue
  for b,w in graph[a]:
   nd=cost+w
   if nd<d.get(b,1e30):d[b]=nd;prev[b]=a;heapq.heappush(queue,(nd,b))
 dest=min(d,key=lambda n:dist(nodes[n],pin))
 route=[dest]
 while route[-1]!=start:route.append(prev[route[-1]])
 route=list(reversed(route));rg=[nodes[n] for n in route]
 print(name,'route length',round(d[dest]),'endpoint distance',round(dist(nodes[dest],pin)))
 (DATA/f'{name}-route.json').write_text(json.dumps({'pin':pin,'roadRoute':rg,'endpointDistanceMeters':round(dist(nodes[dest],pin))},indent=2))
 parts=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="title desc">',f'<title id="title">APTLAK — {c["title"]}</title>','<desc id="desc">Orientační mapa hlavních silnic a zvýrazněného příjezdu do provozovny. Sever je nahoře.</desc>', '<defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#e6ebf2" stroke-width=".7"/></pattern><filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#182a42" flood-opacity=".15"/></filter></defs>', '<rect width="800" height="640" fill="#f0f3f7"/><rect width="800" height="640" fill="url(#grid)"/>']
 def stroke(g,color,width,extra=''):
  parts.append(f'<path d="{path(g)}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" {extra}/>')
 buildings=[]
 for e in els:
  g=e['geometry'];t=e['tags']
  if not g or not visible(g):continue
  if t.get('landuse') in ['forest','grass','meadow','recreation_ground'] or t.get('natural') in ['wood','scrub']:
   parts.append(f'<path d="{path(g,True)}" fill="#e2eae5" opacity=".7"/>')
  if t.get('natural')=='water' or t.get('landuse')=='reservoir':parts.append(f'<path d="{path(g,True)}" fill="#cbdff2"/>')
  if 'waterway' in t:stroke(g,'#c5d9eb',2.5)
  if 'building' in t:buildings.append(path(g,True))
 parts.append('<path d="'+' '.join(buildings)+'" fill="#dde3ec" stroke="#d1d9e4" stroke-width=".6"/>')
 for e in roads:
  if visible(e['geometry']):stroke(e['geometry'],'#ffffff',8 if e['tags']['highway']!='service' else 4)
 for e in roads:
  if e['tags']['highway'] in ['primary','secondary'] and visible(e['geometry']):
   stroke(e['geometry'],'#fff',17);stroke(e['geometry'],'#9eb6ed',11 if e['tags']['highway']=='primary' else 8)
 for e in els:
  if e['tags'].get('railway')=='rail' and visible(e['geometry']):
   stroke(e['geometry'],'#bac4d1',2);stroke(e['geometry'],'#f0f3f7',1,'stroke-dasharray="6 6"')
 stroke(rg,'#fff',13);stroke(rg,BLUE,7)
 if name=='policka':
  # The same mapped access road also connects directly to II/360 on the east.
  east_access=next(e for e in roads if e['id']=='708908576')['geometry']
  junction=next(i for i,n in enumerate(east_access) if abs(n['lat']-49.7201244)<1e-7)
  stroke(east_access[:junction+1],'#fff',13);stroke(east_access[:junction+1],BLUE,7)

 # The small dotted finish joins the mapped driveway to the supplied building point.
 stroke([nodes[dest],pin],BLUE,4,'stroke-dasharray="3 6"')
 def label(x,y,text,size=22,color='#647185',anchor='start',weight=400):
  parts.append(f'<text x="{x}" y="{y}" font-family="Arial,Helvetica,sans-serif" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}" fill="{color}" stroke="#f0f3f7" stroke-width="5" paint-order="stroke">{html.escape(text)}</text>')
 def badge(x,y,text):
  width=len(text)*13+24
  parts.append(f'<rect x="{x-width/2}" y="{y-20}" width="{width}" height="32" rx="7" fill="#fff" stroke="#a7bbe5"/><text x="{x}" y="{y+3}" text-anchor="middle" font-family="Arial,sans-serif" font-size="21" font-weight="700" fill="{BLUE}">{text}</text>')
 def direction(x,y,lines,align='start'):
  for i,txt in enumerate(lines):label(x,y+29*i,txt,24,BLUE,align,600)
 if name=='borova':
  direction(38,49,['↖ Hlinsko'])
  direction(760,185,['Polička · Svitavy →'],'end')
  direction(30,535,['↓ Jimramov'])
  label(420,365,'Borová',35,'#8190a7','middle',500)
  badge(336,154,'I/34');badge(184,405,'II/357')
  label(516,332,'Příjezd z I/34',22,BLUE)
  label(600,437,'Železnice',18)
 else:
  direction(695,45,['↑ Litomyšl'],'end')
  direction(28,354,['← Borová','Hlinsko'])
  direction(765,365,['Svitavy ↗'],'end')
  label(448,462,'Polička',35,'#8190a7','middle',500)
  label(205,304,'Střítežská',22,BLUE)
  label(578,261,'T. Novákové',21)
  label(526,582,'Synský rybník',20,'#728da7','middle')
  label(474,242,'Nádraží',19)
  badge(170,407,'I/34');badge(678,325,'I/34');badge(565,105,'II/360')
 # North marker in a white compass pill.
 parts.append('<g transform="translate(744,562)"><rect x="-23" y="-33" width="46" height="74" rx="23" fill="#fff"/><path d="M0 -14L-8 8L0 3L8 8Z" fill="#647185"/><text x="0" y="28" font-family="Arial" font-size="17" text-anchor="middle" fill="#647185">S</text></g>')
 x,y=xy(pin)
 parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="31" fill="{BLUE}" opacity=".1"/><circle cx="{x:.1f}" cy="{y:.1f}" r="15" fill="{BLUE}" stroke="white" stroke-width="5"/>')
 # Small floating label stays clear of the incoming highlighted street.
 lx=x-16;ly=y+26
 parts.append(f'<g filter="url(#shadow)"><rect x="{lx:.1f}" y="{ly:.1f}" width="156" height="62" rx="12" fill="{BLUE}"/><text x="{lx+18:.1f}" y="{ly+29:.1f}" font-family="Arial,sans-serif" font-size="26" font-weight="700" fill="#fff">APTLAK</text><text x="{lx+18:.1f}" y="{ly+49:.1f}" font-family="Arial,sans-serif" font-size="16" fill="#e0e8ff">{c["title"]}</text></g>')
 parts.append('</svg>');(OUT/f'aptlak-{name}.svg').write_text('\n'.join(parts))
