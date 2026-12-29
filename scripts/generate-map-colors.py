from pathlib import Path
import re
# Only roads and their navigation accents change. The underlying map stays intact.
palettes={
 'zluta':{'route':'#ffc400','road':'#ffe14a','text':'#846100','badge':'#ffc400','badge_text':'#182a42'},
 'zelena':{'route':'#00af45','road':'#37cc65','text':'#087d32','badge':'#00af45','badge_text':'#102b1a'},
 'cervena':{'route':'#f02030','road':'#ff5a65','text':'#c71b29','badge':'#c71b29','badge_text':'#ffffff'},
}
for place in ['borova','policka']:
 original=Path(f'public/maps/aptlak-{place}.svg').read_text()
 for color,palette in palettes.items():
  def accent_tag(match):
   tag=match[0]
   if tag.startswith('<path'):
    return tag.replace('stroke="#2354da"','stroke="'+palette['route']+'"').replace('stroke="#9eb6ed"','stroke="'+palette['road']+'"')
   if tag.startswith('<text'):
    return tag.replace('fill="#2354da"','fill="'+palette['text']+'"').replace('fill="#e0e8ff"','fill="'+palette['badge_text']+'"').replace('fill="#fff"','fill="'+palette['badge_text']+'"')
   if tag.startswith('<circle'):
    return tag.replace('fill="#2354da"','fill="'+palette['route']+'"')
   return tag.replace('fill="#2354da"','fill="'+palette['badge']+'"').replace('stroke="#a7bbe5"','stroke="'+palette['road']+'"')
  variant=re.sub(r'<(?:path|text|rect|circle)\b[^>]*>',accent_tag,original)
  Path(f'public/maps/aptlak-{place}-{color}.svg').write_text(variant)
print('MAP ACCENTS GENERATED: 6 variants, unchanged base map')
