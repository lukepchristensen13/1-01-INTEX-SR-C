from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
pdfmetrics.registerFont(TTFont('MB','mont-bold.ttf')); pdfmetrics.registerFont(TTFont('MS','mont-semibold.ttf'))
NAVY=colors.HexColor('#123E8C'); INK=colors.HexColor('#14213D'); LINE=colors.HexColor('#E3E6DE')
ss=getSampleStyleSheet()
H1=ParagraphStyle('h1',fontName='MB',fontSize=24,leading=28,textColor=NAVY,spaceAfter=4)
H2=ParagraphStyle('h2',fontName='MB',fontSize=14,leading=18,textColor=NAVY,spaceBefore=14,spaceAfter=6)
P=ParagraphStyle('p',parent=ss['Normal'],fontSize=10,leading=14.5,textColor=INK,spaceAfter=6)
SM=ParagraphStyle('sm',parent=P,fontSize=8.5,leading=12,textColor=colors.HexColor('#3B4556'))
B='brand/png/'
def box(img,w,h,bg):
    t=Table([[Image(img,width=w,height=h)]],colWidths=[w+16*mm],rowHeights=[h+12*mm])
    t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),colors.HexColor(bg)),('ALIGN',(0,0),(-1,-1),'CENTER'),('VALIGN',(0,0),(-1,-1),'MIDDLE'),('BOX',(0,0),(-1,-1),0.5,LINE)]))
    return t
ratio=370/1222
import re; vb=re.search(r'viewBox="0 0 (\d+) 370"',open('brand/srca-logo-full-color.svg').read()); ratio=370/int(vb.group(1))
s=[]
s+=[Image(B+'srca-logo-full-color-1200.png',width=90*mm,height=90*mm*ratio),Spacer(1,10),Paragraph('Brand guide',H1),Paragraph('Solomon Rise &amp; Care Association · version 1 · December 2026',SM),Spacer(1,6),
 Paragraph('A simple, warm identity that works on a phone screen, a donor report and a T-shirt printed on a low-cost local printer. The mark shows the sun rising over a Solomon Islands island and the sea, the star from the national flag, and the name "Rise &amp; Care". It avoids traditional motifs, custom designs and church symbols that belong to particular communities, so it can be used anywhere in the country without taking anything that isn\'t SRCA\'s.',P)]
s+=[Paragraph('Logo versions',H2),Paragraph('Use the full logo wherever there is room. Use the icon when space is small or square: app icon, favicon, social media avatar, stamps. Every version has a color, one-color black and one-color white file.',P)]
row=lambda a,b: Table([[a,b]],colWidths=[85*mm,85*mm])
w=70*mm
s+=[row(box(B+'srca-logo-full-color-1200.png',w,w*ratio,'#FFFFFF'),box(B+'srca-logo-full-white-1200.png',w,w*ratio,'#123E8C')),Spacer(1,6),
    row(box(B+'srca-logo-full-black-1200.png',w,w*ratio,'#FFFFFF'),Table([[box(B+'srca-icon-color-512.png',22*mm,22*mm,'#FFFFFF'),box(B+'srca-icon-black-512.png',22*mm,22*mm,'#FFFFFF'),box(B+'srca-icon-white-512.png',22*mm,22*mm,'#0F2A5C')]]))]
s+=[Paragraph('Rules',H2)]
for t in ['<b>Clear space:</b> keep empty space around the logo at least the height of the star on every side.',
          '<b>Minimum size:</b> full logo 35 mm wide in print, 160 px on screens. Below that, use the icon (it stays readable at 16 px as a favicon).',
          '<b>One-color printing:</b> the shapes never overlap, so the black or white version prints cleanly on a single-ink printer, a stamp, or screen-printed cloth.',
          '<b>Don\'t</b> stretch, rotate, recolor outside this palette, add shadows, or place the color logo on a busy photo. On photos and dark colors, use the white version.']:
    s.append(Paragraph(t,P,bulletText='•'))
s+=[PageBreak(),Paragraph('Colors',H2),Paragraph('Every text color pair below meets WCAG 2.2 AA (at least 4.5 : 1). Sun yellow is for shapes and buttons with dark text only; never use yellow text on white.',P)]
data=[['','Name','Hex','RGB','Use','Contrast']]
pal=[('#123E8C','Pacific navy','18 62 140','Logo words, headings, links, header and results bands','10.0 : 1 on white'),
     ('#0F2A5C','Deep navy','15 42 92','Footer, admin menu, dark backgrounds','13.9 : 1 with white text'),
     ('#2E7D32','Island green','46 125 50','"ASSOCIATION", main buttons, success','5.1 : 1 on white'),
     ('#1E5BC6','Sea blue','30 91 198','Waves, secondary accents','6.2 : 1 on white'),
     ('#F5C21B','Sun yellow','245 194 27','Sun, highlights, buttons with dark text','9.6 : 1 with ink text'),
     ('#14213D','Ink','20 33 61','Body text','15.0 : 1 on sand'),
     ('#F7F8F4','Sand','247 248 244','Page background','—')]
for hx,n,rgb,u,c in pal: data.append(['',n,hx,rgb,Paragraph(u,SM),Paragraph(c,SM)])
t=Table(data,colWidths=[10*mm,26*mm,20*mm,22*mm,60*mm,32*mm])
st=[('FONTNAME',(0,0),(-1,0),'Helvetica-Bold'),('FONTSIZE',(0,0),(-1,-1),8.5),('LINEBELOW',(0,0),(-1,-1),0.5,LINE),('VALIGN',(0,0),(-1,-1),'MIDDLE'),('TOPPADDING',(0,0),(-1,-1),6),('BOTTOMPADDING',(0,0),(-1,-1),6)]
for i,(hx,*_) in enumerate(pal,1): st.append(('BACKGROUND',(0,i),(0,i),colors.HexColor(hx)))
st.append(('BOX',(0,7),(0,7),0.5,LINE))
t.setStyle(TableStyle(st)); s.append(t)
s+=[Paragraph('Typography',H2),
 Paragraph('<font name="MB" size="16" color="#123E8C">Montserrat Bold</font> for headings in print, posters and slides. <font name="MS">Montserrat SemiBold</font> for small labels. Free from Google Fonts (Open Font License).',P),
 Paragraph('<b>Inter</b> (free, Google Fonts) for body text in print and documents.',P),
 Paragraph('<b>On the website and field app</b> we use each phone\'s built-in system font (Roboto on Android) instead of downloading fonts. This keeps every page under 1 MB on first load and readable within seconds on slow 3G, which matters more in the Solomon Islands than an exact typeface. Headings stay bold, navy and short.',P),
 Paragraph('Photo style',H2)]
for t in ['<b>Real people, real places.</b> Use SRCA\'s own photos from the field: families at their new tank, crews building, students in class. No stock photos of other countries.',
          '<b>Dignity first.</b> Show people as capable and active (working, learning, smiling at a finished home), never as helpless. Avoid photos of people in distress.',
          '<b>Consent, always.</b> Only use photos where everyone shown has given permission, recorded in the field app; a parent or guardian for children. Withdrawn consent means the photo comes down everywhere.',
          '<b>Before and after.</b> Pair a "before" with an "after" from the same place to show change.',
          '<b>Light and simple.</b> Natural daylight, eye level, one clear subject. Crop tightly so photos still read on a small phone screen.',
          '<b>Keep files small.</b> The field app compresses photos on the phone (1280 px, about 150 KB). For the website, export at 1600 px wide or less.']:
    s.append(Paragraph(t,P,bulletText='•'))
s+=[Paragraph('Files and ownership',H2),
 Paragraph('All files are in the <b>brand/</b> folder of the website code: SVG (vector, for web and editing), PNG (for documents and social media, transparent backgrounds) and PDF (for printers). <b>srca-logo-full-color-EDITABLE.svg</b> has live text for editing in Figma, Inkscape or Illustrator; <b>source/make_logo.py</b> regenerates every version. Solomon Rise &amp; Care Association owns all rights to this logo and brand.',P)]
SimpleDocTemplate('brand/SRCA-brand-guide.pdf',pagesize=A4,leftMargin=18*mm,rightMargin=18*mm,topMargin=16*mm,bottomMargin=16*mm,title='SRCA brand guide',author='Solomon Rise & Care Association').build(s)
print('ok')
