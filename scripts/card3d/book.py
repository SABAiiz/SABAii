# สมุด 3 มิติของการ์ดแบบป๊อปอัป (0.99.55 · ฉากใหม่ 0.99.61) · รันเมื่อจะปรับโมเดลเท่านั้น แอปใช้แค่รูปใน assets/card/
#   pip install bpy==4.5.18 (Python 3.11) numpy pillow · for k in base occ p0 p1 p2: python book.py -- $k $k 96 100 · แล้ว python layers.py ./ ../../assets/card/pop · แก้แค่เนื้อกระดาษ: เรนเดอร์ base กับ tbase พอ แล้วเติมคำว่า paper ท้าย layers.py · ฉากรูปแนวตั้ง (ปฏิทินใบใหญ่ฝั่งขวา): tbase tocc tq0 tq1 แล้ว python layers.py ./t ../../assets/card/pop-t
#   base = สมุดเปล่า · occ = ส่วนที่หน้าสมุดบังรูป · p0 p1 p2 = เงาของรูปแนวนอน จัตุรัส แนวตั้ง · ตัวรูปแอปวาดเอง ไม่มีกรอบ
import bpy, math, json, sys
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view as w2c
A=sys.argv[sys.argv.index('--')+1:]; OUT,KIND,SAMPLES,SCALE=A[0],A[1],int(A[2]),int(A[3]); CAL=True; UP=250; TALL=KIND[0]=='t'; KIND=KIND[1:] if TALL else KIND; CK,CX,CY=(1.7,1.16,-.42) if TALL else (1,1.38,-.62); PX=-.735 if TALL else 0
PAN={'occ':(6.6,3.9),'q0':(2.75,3.66),'q1':(1.98,3.78),'p0':(3.58,2.56),'p1':(3.03,3.03),'p2':(2.34,3.44)}.get(KIND)
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
RX,RY=1080,1000+UP
def mat(name,col,rough=.55,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough
    b.inputs['Specular IOR Level'].default_value=k.get('spec',.3); m['id']=k.get('id','w'); return m
def srgb(h): return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 if int(h[i:i+2],16)>10 else int(h[i:i+2],16)/3294.6 for i in(1,3,5))
paper=mat('paper',(.9,.9,.89),.8); edge=mat('edge',(.86,.86,.85),.9); cover=mat('cover',(.86,.86,.86),.42,id='c',spec=.45); floor=mat('floor',(.84,.84,.84),.9,id='f',spec=0); board=mat('board',(.93,.93,.92),.7); head=mat('head',(.86,.86,.86),.45,id='c')
metal=mat('metal',(.75,.76,.78),.25); metal.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=1
boardp=mat('boardp',(.93,.93,.92),.7,id='p'); boardc=mat('boardc',(.93,.93,.92),.7,id='k'); metalc=mat('metalc',(.75,.76,.78),.25,id='k'); metalc.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=1
# เนื้อกระดาษ (0.99.63): ขาวอุ่น มีเส้นใย ฝ้าจาง ๆ ผิวสาก · เส้นบรรทัดหมึกไม่เท่ากันทั้งเส้น · ขอบเล่มเป็นแผ่น ๆ หนาบางไม่เท่ากัน
SHEET=(.945,.93,.89)
def kit(m):
    t=m.node_tree; N=t.nodes; L=t.links; g=N.new('ShaderNodeNewGeometry'); s=N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'],s.inputs[0])
    def ma(op,a,b_=0,c=None):
        n=N.new('ShaderNodeMath'); n.operation=op
        for i,v in enumerate((a,b_)+((c,) if c is not None else ())):
            if isinstance(v,(int,float)): n.inputs[i].default_value=v
            else: L.new(v,n.inputs[i])
        return n.outputs[0]
    def noise(sc,det=2,stretch=(1,1,1),turn=0): # 0..1 กลางที่ .5
        q=N.new('ShaderNodeMapping'); q.inputs['Scale'].default_value=stretch; q.inputs['Rotation'].default_value=(0,0,turn); L.new(g.outputs['Position'],q.inputs[0])
        n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=sc; n.inputs['Detail'].default_value=det; L.new(q.outputs[0],n.inputs['Vector']); return n.outputs[0]
    def ramp(v,a,b_,c=0,d=1):
        r=N.new('ShaderNodeMapRange'); r.interpolation_type='SMOOTHSTEP'; L.new(v,r.inputs[0])
        for i,x in enumerate((a,b_,c,d)): r.inputs[i+1].default_value=x
        return r.outputs[0]
    def mix(a,fac,col,mode='MIX'):
        n=N.new('ShaderNodeMix'); n.data_type='RGBA'; n.blend_type=mode
        if isinstance(fac,(int,float)): n.inputs['Factor'].default_value=fac
        else: L.new(fac,n.inputs['Factor'])
        for k,v in(('A',a),('B',col)):
            q=[i for i in n.inputs if i.name==k and i.type=='RGBA'][0]
            if isinstance(v,tuple): q.default_value=(*v,1)
            else: L.new(v,q)
        return [o for o in n.outputs if o.type=='RGBA'][0]
    return N,L,s,ma,noise,ramp,mix,N['Principled BSDF']
def grain(m,col,amt=1):
    """สีเนื้อ + ผิวสาก · คืนสีให้ไปลากเส้นทับ"""
    N,L,s,ma,noise,ramp,mix,b=k=kit(m)
    tooth=noise(84,3); cloud=noise(2.6,3); fib=[ramp(noise(30,2,(1,.09,1),r),.60,.74) for r in(.5,1.7,2.7)]
    c=mix(col,ramp(cloud,.35,.68,0,.5*amt),tuple(v*f for v,f in zip(col,(.955,.945,.915))))
    c=mix(c,ramp(tooth,.36,.66,.27*amt,0),tuple(v*f for v,f in zip(col,(.80,.79,.76))))
    for f in fib: c=mix(c,ma('MULTIPLY',f,.17*amt),tuple(v*f_ for v,f_ in zip(col,(.80,.77,.70))))
    h=ma('ADD',ma('MULTIPLY',tooth,.0068),ma('MULTIPLY',cloud,.055)); u=N.new('ShaderNodeBump'); u.inputs['Strength'].default_value=.55*amt; u.inputs['Distance'].default_value=1; L.new(h,u.inputs['Height']); L.new(u.outputs[0],b.inputs['Normal'])
    L.new(c,b.inputs['Base Color']); return c,k
def ruled(m):
    c,(N,L,s,ma,noise,ramp,mix,b)=grain(m,SHEET); ink=ramp(noise(48,3),.28,.60,.62,.95); fade=ramp(noise(3.2,1),.3,.7,.72,1); ink=ma('MULTIPLY',ink,fade)
    soft=lambda d,w:ramp(d,w*.45,w*1.45,1,0) # ขอบเส้นซึมนิด ๆ
    line=ma('MULTIPLY',soft(ma('ABSOLUTE',ma('SUBTRACT',ma('FLOORED_MODULO',s.outputs['Y'],.2),.1)),.0075),ma('LESS_THAN',s.outputs['Y'],1.12))
    c=mix(c,ma('MULTIPLY',line,ink),srgb('#8FB0DC')); mar=ma('ADD',soft(ma('ABSOLUTE',ma('SUBTRACT',s.outputs['X'],.42)),.0068),soft(ma('ABSOLUTE',ma('ADD',s.outputs['X'],1.72)),.0068)); L.new(mix(c,ma('MULTIPLY',mar,ink),srgb('#E58A92')),b.inputs['Base Color'])
ruled(paper)
for m in(board,boardp,boardc): grain(m,(.94,.93,.905),.35)
def stripes(m):
    N,L,s,ma,noise,ramp,mix,b=kit(m)
    thin=ramp(noise(1,2,(.5,.5,150)),.36,.60); fat=ramp(noise(1,1,(.35,.35,38)),.34,.56,.55,1) # แผ่นบาง ๆ + ปึกที่เผยอ
    v=ma('MULTIPLY',thin,fat); L.new(mix((.50,.475,.43),v,(.93,.91,.865)),b.inputs['Base Color'])
stripes(edge)
PW,PD,T=2.12,2.75,.24
def prof(x,lift=0): return .075+T*(1-math.exp(-x/.10))*(1+.42*math.exp(-((x-.42)/.62)**2))+lift*max(0,x/PW)**3
def inset(y,r):
    d=PD/2-abs(y); return r-math.sqrt(max(0,r*r-(r-d)**2)) if d<r else 0
def pages(side,lift=0,solid=True,off=0,wid=PW):
    nx,ny=70,80; ys=[-PD/2+PD*(.5-.5*math.cos(math.pi*j/ny)) for j in range(ny+1)]; V=[];F=[];M=[]
    for y in ys:
        xm=wid-inset(y,.2)
        for i in range(nx+1):
            x=xm*(i/nx)**1.5; V.append((side*x,y,prof(x,lift)+off))
    id=lambda i,j:j*(nx+1)+i
    for j in range(ny):
        for i in range(nx): F.append((id(i,j),id(i+1,j),id(i+1,j+1),id(i,j+1)));M.append(0)
    if solid:
        ring=[id(i,0) for i in range(nx+1)]+[id(nx,j) for j in range(1,ny+1)]+[id(i,ny) for i in range(nx-1,-1,-1)]; b=len(V)
        for r in ring: x,y,z=V[r]; V.append((x,y,.07))
        for a in range(len(ring)-1): F.append((ring[a],b+a,b+a+1,ring[a+1]));M.append(1)
    me=bpy.data.meshes.new('p'); me.from_pydata(V,[],F); me.materials.append(paper); me.materials.append(edge)
    for p,m in zip(me.polygons,M): p.material_index=m; p.use_smooth=(m==0)
    o=bpy.data.objects.new('p',me); S.collection.objects.link(o)
    bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False); return o
for s in(-1,1): pages(s); 
pages(1,.16,False,.012,PW-.02); pages(-1,.05,False,.010,PW-.02); pages(1,.07,False,.006,PW-.01)
def rrect(w,h,t,r,m,bev=.02,seg=10):
    pts=[]
    for cx,cy,a in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(seg+1): q=math.radians(a+90*i/seg); pts.append((cx+r*math.cos(q),cy+r*math.sin(q)))
    n=len(pts); V=[(x,y,-t/2) for x,y in pts]+[(x,y,t/2) for x,y in pts]; F=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    me=bpy.data.meshes.new('r'); me.from_pydata(V,[],F); me.materials.append(m); o=bpy.data.objects.new('r',me); S.collection.objects.link(o)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=4; b.limit_method='ANGLE'; b.angle_limit=math.radians(50)
    for p in me.polygons: p.use_smooth=True
    me.set_sharp_from_angle(angle=math.radians(40)); return o
c=rrect(PW*2+.26,PD+.24,.075,.27,cover,.03); c.location=(0,0,.0375)
bpy.ops.mesh.primitive_plane_add(size=80); f=bpy.context.object; f.data.materials.append(floor)
# กล้องยาว มองจากหน้าสมุดลงมา
EL=math.radians(33); DIST=17; tgt=Vector((0,.12,.92)); d=Vector((0,-math.cos(EL),math.sin(EL)))
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); co.location=tgt+d*DIST; co.rotation_euler=(math.pi/2-EL,0,0); cam.sensor_fit='HORIZONTAL'; cam.lens=36*DIST/5.15; S.camera=co; cam.shift_y=(RY-1000)/2/RX
rot=Matrix.Rotation(math.pi/2-EL,4,'X')
def face(o,x,y,z,h): # ขอบล่างอยู่ที่ (x,y,z) หันหน้าหากล้องพอดี → ในภาพเป็นสี่เหลี่ยมตรง
    o.matrix_world=Matrix.Translation(Vector((x,y,z))+Vector((0,math.sin(EL),math.cos(EL)))*(h/2))@rot
BW,BH=PAN or (1,1); pan=rrect(BW,BH,.05,.13*min(BW,BH),boardp,.012) if PAN else None
if PAN: face(pan,PX,.30,.25,BH)
CW,CH=.98*CK,1.02*CK
if CAL:
    cb=rrect(CW,CH,.13,.1*CK,boardc,.018); face(cb,CX,CY,.33,CH); hd=rrect(CW+.006,.27*CK,.137,.085*CK,head,.018); hd.matrix_world=cb.matrix_world@Matrix.Translation((0,CH/2-.135*CK+.003,.001))
    for sx in(-.24*CK,.24*CK):
        bpy.ops.mesh.primitive_torus_add(major_radius=.075*CK**.6,minor_radius=.018*CK**.6,major_segments=40,minor_segments=14); t=bpy.context.object; t.data.materials.append(metalc); [setattr(p,'use_smooth',True) for p in t.data.polygons]; t.matrix_world=cb.matrix_world@Matrix.Translation((sx,CH/2,.045))@Matrix.Rotation(math.pi/2,4,'Y')
# ดินสอวางบนหน้าซ้าย
wood=mat('wood',srgb('#EBC79A'),.7); yel=mat('yel',srgb('#FFC233'),.35,spec=.5); lead=mat('lead',srgb('#2A2F45'),.5); pink=mat('pink',srgb('#F48FA6'),.7)
def cyl(r1,r2,h,z,m,v=6,sm=False):
    bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r1,radius2=r2,depth=h); o=bpy.context.object; o.data.materials.append(m); o.location=(0,0,z)
    if sm: [setattr(p,'use_smooth',True) for p in o.data.polygons]; o.data.set_sharp_from_angle(angle=math.radians(40))
    else: b=o.modifiers.new('b','BEVEL'); b.width=.008; b.segments=3
    return o
R=.075; parts=[cyl(R,R,1.25,0,yel),cyl(R*.97,.026,.2,.725,wood,24,True),cyl(.026,.004,.05,.85,lead,24,True),cyl(R*1.02,R*1.02,.12,-.68,metal,32,True),cyl(R*.98,R*.9,.13,-.8,pink,32,True)]
bpy.context.view_layer.update(); P=Matrix.Translation((-1.22,-.86,.075+T+.075+.035))@Matrix.Rotation(math.radians(24),4,'Z')@Matrix.Rotation(math.radians(90),4,'Y')@Matrix.Rotation(math.radians(30),4,'Z')
for o in parts: o.matrix_world=P@o.matrix_world
# แสง
def area(loc,size,pw,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=pw; l.color=col; o=bpy.data.objects.new('a',l); S.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector((0,0,.4))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
area((-5,-3.2,8.5),2.6,470,(1,.985,.96)); area((6,-6,5),6,60,(.93,.96,1))
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.95,.97,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.40
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=SAMPLES; S.cycles.use_denoising=True; S.cycles.max_bounces=6; S.render.resolution_x=RX; S.render.resolution_y=RY; S.render.resolution_percentage=SCALE; S.view_settings.view_transform='Standard'; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_depth='8'
S.render.filepath=OUT+'.png'
if KIND!='occ': bpy.ops.render.render(write_still=True)
def box(o,w,h):
    q=[w2c(S,co,o.matrix_world@Vector((x*w/2,y*h/2,.03))) for x in(-1,1) for y in(-1,1)]; return [round(min(p.x for p in q)*RX,1),round((1-max(p.y for p in q))*RY,1),round(max(p.x for p in q)*RX,1),round((1-min(p.y for p in q))*RY,1)]
json.dump({'size':[RX,RY],'panel':box(pan,BW,BH) if PAN else None,'cal':box(cb,CW,CH) if CAL else None},open(OUT+'.json','w'))
# หน้ากาก: แดง = ของสีจริง เขียว = ส่วนที่ย้อมสี
for m in bpy.data.materials:
    if not m.use_nodes: continue
    n=m.node_tree; e=n.nodes.new('ShaderNodeEmission'); i=m.get('id','w'); e.inputs[0].default_value=((1,0,0,1) if i=='w' else (0,1,0,1) if i=='c' else (0,0,1,1) if i=='k' else (1,1,0,1) if i=='p' else (0,0,0,1)); n.links.new(e.outputs[0],n.nodes['Material Output'].inputs[0])
w.node_tree.nodes['Background'].inputs[1].default_value=0
for o in S.objects:
    if o.type=='LIGHT': o.hide_render=True
S.cycles.samples=24; S.cycles.use_denoising=False; S.cycles.max_bounces=0; S.view_settings.view_transform='Raw' if 'Raw' in [x.name for x in type(S.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Standard'
S.render.filepath=OUT+'-id.png'; bpy.ops.render.render(write_still=True)
