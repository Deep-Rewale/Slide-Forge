"""Create six original SlideForge scenes and stills with Blender 4.5.

blender -b --factory-startup --python-exit-code 1 --python scripts/build-signal-scenes.py -- ATLAS_DIR OUTPUT_DIR
Append --models-only to skip the still renders.
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
atlas_path = Path(args[0]) / "signal-atlas.jpg"
output = Path(args[1])
output.mkdir(parents=True, exist_ok=True)


def rgba(code):
    values = [int(code[index:index + 2], 16) / 255 for index in (0, 2, 4)]
    return tuple(value / 12.92 if value < .04045 else ((value + .055) / 1.055) ** 2.4 for value in values) + (1,)


def stock(name, color, roughness=.46, metal=0, glow=0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = rgba(color)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = material.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Emission Color"].default_value = material.diffuse_color
    shader.inputs["Emission Strength"].default_value = glow
    return material


def link(name, data, parent, location):
    item = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(item)
    item.parent = parent
    item.location = location
    return item


def mesh(name, parent, location, verts, faces, materials):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    item = link(name, data, parent, location)
    for material in materials:
        item.data.materials.append(material)
    return item


def bevel(item, width):
    rounded = item.modifiers.new("Polished edge", "BEVEL")
    rounded.width = width
    rounded.segments = 3
    item.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return item


def panel(name, parent, location, size, material, corner=.08):
    w, d, t = [value / 2 for value in size]
    r = min(corner, w * .75, d * .75)
    shape = [(-w+r, -d), (w-r, -d), (w, -d+r), (w, d-r), (w-r, d), (-w+r, d), (-w, d-r), (-w, -d+r)]
    verts = [(x,y,z) for z in (-t,t) for x,y in shape]
    faces = [tuple(range(7,-1,-1)), tuple(range(8,16))] + [(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)]
    return bevel(mesh(name,parent,location,verts,faces,[material]), min(t*.65,.032))


def paper(name, parent, location, size, tile=None, curl=.07, color=None):
    width, depth = size
    columns, rows, thickness = 10, 12, .014
    grid = [(i/columns, j/rows) for j in range(rows+1) for i in range(columns+1)]
    top = [((u-.5)*width,(v-.5)*depth,curl*(3.7*abs(u-.38)**3+.47*v*v+.14*math.sin(u*6+v*4))) for u,v in grid]
    count = len(top)
    verts = top + [(x,y,z-thickness) for x,y,z in top]
    faces = []
    for j in range(rows):
        for i in range(columns):
            n = j*(columns+1)+i
            faces.append((n,n+1,n+columns+2,n+columns+1))
    front = len(faces)
    faces.extend(tuple(count+i for i in reversed(face)) for face in faces[:front])
    rim = list(range(columns+1)) + [i*(columns+1)+columns for i in range(1,rows+1)]
    rim += [rows*(columns+1)+i for i in reversed(range(columns))]
    rim += [j*(columns+1) for j in reversed(range(1,rows))]
    faces.extend((b,a,a+count,b+count) for a,b in zip(rim,rim[1:]+rim[:1]))
    item = mesh(name,parent,location,verts,faces,[printed if tile is not None else color or matte, edge])
    uv = item.data.uv_layers.new(name="Signal atlas")
    for face in item.data.polygons:
        face.use_smooth = face.index < front * 2
        face.material_index = 0 if face.index < front else 1
        if tile is not None:
            for loop in face.loop_indices:
                u,v = grid[item.data.loops[loop].vertex_index % count]
                uv.data[loop].uv = ((tile%4+.004+u*.992)/4, (3-tile//4+.004+v*.992)/4)
    return item


def motion(item, start, end, rotation=(0,0,0), final_rotation=(0,0,0), frames=(1, 49), scales=(1,1)):
    for frame, position, angles, scale in zip(frames,(start,end),(rotation,final_rotation),scales):
        item.location = position
        item.rotation_euler = angles
        item.scale = (scale,) * 3
        item.keyframe_insert(data_path="location", frame=frame)
        item.keyframe_insert(data_path="rotation_euler", frame=frame)
        item.keyframe_insert(data_path="scale", frame=frame)
    return item


def ring(name, parent, location, radius, material, arc=(0, math.tau)):
    steps = 72
    verts = [(math.cos(arc[0]+i*(arc[1]-arc[0])/steps)*(radius+w),
              math.sin(arc[0]+i*(arc[1]-arc[0])/steps)*(radius+w),0)
             for i in range(steps+1) for w in (-.013,.013)]
    return mesh(name,parent,location,verts,[(i,i+1,i+3,i+2) for i in range(0,steps*2,2)],[material])


def files(root, hero=False):
    groups = []
    names = ("PDF Field report", "DOCX Narrative brief", "XLSX Q4 workbook", "PNG West region")
    centers = [(1.55,.8,1.18),(2.65,.34,.83),(1.9,-.61,.53),(.71,-.74,.22)] if hero else [
        (-1.60,.24,.28),(-.57,.07,.38),(.51,.27,.53),(1.64,.34,.82)]
    for i,(name,center) in enumerate(zip(names,centers)):
        doc = link(name, None, root, center)
        groups.append(doc)
        width, depth = (2.0,2.58) if hero else (1.58,2.04)
        for leaf in range(5):
            paper(f"{name} / leaf {leaf+1}",doc,(leaf*.012,-leaf*.023,-leaf*.036),(width,depth),
                  i if leaf==0 else None,.25 if leaf==0 else .12, matte if leaf%2==0 else lilac)
        if i in (0,2):
            panel("Lacquered document index",doc,(width*.5,.55,-.085),(.145,.54,.04),acid if i==2 else glass)
        x,y,z = center
        motion(doc,(x*.74,y*.5,z+.05),(x,y,z),(.035,.07,.10+.1*i),(.10+.055*i,-.14+.065*i,-.42+i*.25),frames=(1+i*3,36+i*5))
    return groups


def extraction(root):
    original = link("Open spreadsheet and appendix",None,root,(.35,.2,.08))
    paper("Workbook / data source",original,(.81,0,.07),(2.32,2.92),2,.085)
    flap = paper("Working brief / hinged page",original,(-1.42,0,.06),(2.12,2.92),1,.19)
    motion(flap,(.62,0,.18),(-1.42,0,.09),(0,math.pi*.94,.15),(.10,-.12,0),(1,38))
    extracts = [("Selected text from PDF",4,(1.42,1.87),(0.03,-.86,1.15)),
                ("Extracted table",5,(2.1,1.18),(-1.31,.63,1.47)),("Extracted site image",6,(1.53,.86),(1.84,.96,1.36))]
    for i,(name,tile,size,point) in enumerate(extracts):
        item = paper(name,root,point,size,tile,.025)
        motion(item,(.62+i*.15,.15,.19+i*.023),point,(0,0,-.11),(.42,-.11+.1*i,-.28+.21*i),(7+i*5,42+i*5),(.52,1))
    for i,value in enumerate((48,62,71,84)):
        cell = panel(f"Source cell / {value}",root,(0,0,0),(.31,.31,.12),acid if value == 84 else lilac)
        motion(cell,(1.26,-.68+i*.29,.20),(-.72+i*.43,-1.38,.7+i*.053),(0,0,.05),(.24,0,.14),(17+i*3,42+i*4))
    ring("Q4!F18 reference / sightline",root,(1.95,-.36,.224),.24,acid)


def chart_layers(root, x=.6):
    board = link("Slide chart / editable data",None,root,(x,.37,.94))
    panel("Laminated slide mount",board,(0,0,-.07),(3.20,1.83,.12),glass,.08)
    paper("Slide 03 / editable chart",board,(0,0,.009),(3.15,1.77),13,.018)
    for i,value in enumerate((48,62,71,84)):
        depth = .71*value/100
        left = (-.77+i*.58)
        bar = panel(f"Chart column / {value}",board,(left,0,.06),(.28,depth,.105),acid if i==3 else pigment,.035)
        end = (left,-.48+depth/2,.08)
        motion(bar,(-1.55+i*.43,-1.15,.37+i*.07),end,(.42,0,-.33),(0,0,0),(11+i*4,40+i*3),(.75,1))
    return board


def plan(root):
    outline = paper("Three-part narrative plan",root,(-1.77,.66,1.20),(2.38,1.41),15,.021)
    motion(outline,(-.75,.43,.17),(-1.77,.66,1.20),(.05,0,-.14),(.52,-.12,.08),(1,43))
    deck = chart_layers(root,.72)
    motion(deck,(.54,-.11,.18),(.88,.30,.96),(.04,.12,.13),(.45,-.14,-.18),(1,51))
    for i,tile in enumerate((7,10,12)):
        item = paper("Planned slide / "+str(i+1),root,(0,0,0),(1.50,.86),tile,.035)
        motion(item,(.72,-.05,.27+i*.045),(-1.36+i*1.19,-1.36,.28+i*.043),(0,0,.13),(.2,0,-.15+.18*i),(15+i*5,46+i*4))


def editor(root):
    rig = link("Presentation composition",None,root,(0,.28,.95))
    panel("Anodized editor chassis",rig,(0,0,-.117),(5.67,3.08,.25),glass,.19)
    panel("Recessed workspace surface",rig,(0,0,.024),(5.41,2.85,.035),night,.11)
    for i,tile in enumerate((7,8,9,10,11,12)):
        paper(f"Thumbnail / slide {i+1}",rig,(-2.17,1.03-i*.407,.061),(.68,.382),tile,.005)
    composition = paper("Slide 03 / edit data and layout",rig,(-.14,-.04,.068),(3.15,1.77),9,.006)
    motion(composition,(-.14,-.04,.07),(-.14,-.04,.205),(0,0,0),(.028,0,.012),(1,46))
    panel("Inspector / side rail",rig,(2.13,-.02,.051),(.82,2.08,.045),pigment,.055)
    for i,length in enumerate((.46,.55,.32,.49,.55,.27,.48)):
        panel("Inspector row",rig,(1.88+length/2,.73-i*.207,.09),(length,.035,.023),lilac,.01)
    for i in (-1,1):
        for j in (-1,1):
            corner = panel("Selection handle",rig,(-.15+i*1.54,-.04+j*.87,.235),(.10,.10,.054),acid,.014)
            motion(corner,(-.15+i*1.22,-.04+j*.66,.08),(-.15+i*1.54,-.04+j*.87,.235),frames=(22,52))
    motion(rig,(-.3,.38,.48),(.05,.4,1.05),(.12,0,-.11),(.69,-.10,.08),(1,52))
    for i,tile in enumerate((5,6)):
        asset = paper("Reusable slide element",root,(0,0,0),(1.67,.94),tile,.025)
        motion(asset,(-.58+i*.62,-.34,1.03),(-1.09+i*2.44,-1.38,.50+i*.13),(.52,-.12,.05),(.33,-.12,-.25+i*.37),(7+i*8,52+i*3))


def export_deck(root):
    for i,tile in enumerate((7,8,9,10,11,12)):
        point = (.26+i*.071,-.16+i*.075,.40+i*.14)
        page = link(f"Editable PowerPoint slide {i+1}",None,root,point)
        panel("Slide edge",page,(0,0,-.012),(3.15,1.79,.055),lilac if i%2 else pigment,.052)
        paper("Printed layout",page,(0,0,.023),(3.11,1.75),tile,.02)
        motion(page,(-1.35+i*.52,-.57+(i%2)*.46,.32+i*.28),point,(.29+.075*i,.08,-.48+i*.20),
               (.59,-.05,-.13),frames=(5+i*3,44+i*2),scales=(.78,1))
    lid = link("Finished editable PPTX deck",None,root,(.74,.29,1.46))
    panel("Lacquered export cover",lid,(0,0,-.04),(3.30,1.94,.13),glass,.08)
    paper("Quarterly review / final cover",lid,(0,0,.033),(3.25,1.88),14,.019)
    motion(lid,(.12,1.53,2.20),(.71,.30,1.47),(.82,-.25,.18),(.60,-.05,-.13),(19,58))
    sample = paper("Native chart specimen",root,(-1.65,-.84,.63),(1.91,1.08),9,.025)
    motion(sample,(-.51,.12,1.37),(-1.64,-.87,.79),(.62,0,-.15),(.61,.08,-.28),(17,55))


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def light(name, location, aim, power, color, width, height):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.shape, data.size, data.size_y, data.color = power, "RECTANGLE", width, height, rgba(color)[:3]
    item = link(name,data,None,location)
    item.rotation_euler = (Vector(aim)-item.location).to_track_quat("-Z","Y").to_euler()


matte = stock("Porcelain / coated stock","f3f5ff",.57)
edge = stock("Solid cool paper edge","bec7ed",.60)
lilac = stock("Satin periwinkle","bcc3ff",.34,.18)
night = stock("Indigo / inset enamel","171b43",.44,.22)
glass = stock("Blue anodized aluminum","545eb9",.29,.53)
pigment = stock("Periwinkle lacquer","6e76db",.30,.32)
acid = stock("Chartreuse polymer","dbff64",.30,.14,.09)
floor = stock("Indigo cyc floor","1e2351",.67,.12)
line = stock("Instrument markings","7b87e1",.46,.23,.15)
printed = stock("Signal / UV printed faces","f3f5ff",.68)
printed.node_tree.nodes.get("Principled BSDF").inputs["Specular IOR Level"].default_value = .32
texture = printed.node_tree.nodes.new("ShaderNodeTexImage")
texture.image = bpy.data.images.load(str(atlas_path))
texture.image.pack()
printed.node_tree.links.new(texture.outputs["Color"], printed.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])

scenes = [
    ("opening",lambda root: files(root,True),(4.0,-8.4,5.35),(.26,-.04,.77),47,44),
    ("ingest",files,(.45,-6.7,5.65),(0,.10,.42),51,51),
    ("extract",extraction,(1.36,-7.1,5.88),(.11,.12,.60),48,51),
    ("plan",plan,(1.40,-6.4,5.15),(0,-.04,.67),49,54),
    ("compose",editor,(1.58,-7.6,4.87),(.07,.16,.93),51,55),
    ("export",export_deck,(1.43,-7.3,4.70),(-.13,.02,.97),53,58),
]

for name,make,camera,aim,lens,frame in scenes:
    clear()
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.frame_start, scene.frame_end = 1, 60
    root = link("Signal_" + name,None,None,(0,0,0))
    ground = mesh("Indigo cyclorama",root,(0,0,-.135),[(-60,-60,0),(60,-60,0),(60,60,0),(-60,60,0)],[(0,1,2,3)],[floor])
    origin = (.95,.22,-.123) if name == "opening" else (0,.25,-.123)
    ring("Outer calibration path",root,origin,3.35,line,(.21,5.71))
    ring("Inner calibration path",root,origin,2.94,pigment,(.04,4.32))
    ring("Accent calibration segment",root,origin,3.36,acid,(3.78,4.25))
    for i in range(32):
        angle = math.tau*i/32
        mark = panel("Calibration tick",root,(origin[0]+3.51*math.cos(angle),origin[1]+3.51*math.sin(angle),-.115),(.13,.018,.008),
                     acid if i%8==0 else line,.009)
        mark.rotation_euler.z = angle
    make(root)
    scene.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=str(output / f"signal-{name}.glb"),export_format="GLB",
                              export_extras=True,export_animations=True,export_animation_mode="SCENE",
                              export_cameras=False,export_lights=False,export_apply=True)
    if "--models-only" in args:
        continue
    scene.frame_set(frame)
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = rgba("626ca8")
    scene.world.node_tree.nodes.get("Background").inputs[1].default_value = .45
    light("Broad silver key",(-3,-2,7),(0,0,0),1850,"f6f5ff",5,4)
    light("Indigo rim",(4,3,5),(0,0,1),2350,"a1aeff",4,2)
    light("Long reflection",(-5,4,2),(0,0,.8),800,"a5a9ff",5,2.5)
    light("Near fill",(2,-4,3),(0,0,1),290,"d1ddff",5,3)
    cam = link("Specimen camera",bpy.data.cameras.new("Specimen lens"),None,camera)
    cam.rotation_euler = (Vector(aim)-cam.location).to_track_quat("-Z","Y").to_euler()
    cam.data.lens = lens
    scene.camera = cam
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 14
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.render.resolution_x = 1440 if name == "opening" else 1100
    scene.render.resolution_y = 900 if name == "opening" else 690
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(output / f"signal-{name}.png")
    bpy.ops.render.render(write_still=True)
