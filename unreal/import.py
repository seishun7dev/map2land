"""Runs inside the Unreal editor (Tools, Execute Python Script), after export.mjs. One way only: map to Unreal.
First run: makes the level /Game/Name/Lvl_Name, with the name of the map file. Later runs: updates it.
Rewritten each time: the land layer "Map", all ground paint on it, and every actor with a tag "map:...", trees, water, walls, fences, cliffs.
If you say yes to the character, the level gets the game mode of your project.
Never touched: the land layer "Hand" (sculpt there), and actors that you add yourself."""
import array, base64, json, os, re, unreal as u
HERE = os.path.dirname(os.path.abspath(__file__)); 
D = json.load(open(HERE + '/out/map.json')); DIR = '/Game/' + D['name']; LEVEL = DIR + '/Lvl_' + D['name']; A = json.load(open(HERE + '/assets.json')); lib = u.EditorAssetLibrary
actors = u.get_editor_subsystem(u.EditorActorSubsystem); levels = u.get_editor_subsystem(u.LevelEditorSubsystem); lands = u.get_editor_subsystem(u.LandscapeEditorSubsystem)
tools = u.AssetToolsHelpers.get_asset_tools(); mel = u.MaterialEditingLibrary
def asset(name, cls, factory): p = f'{DIR}/{name}'; return (lib.load_asset(p), False) if lib.does_asset_exist(p) else (tools.create_asset(name, DIR, cls, factory), True)
def numbers(kind, text): a = array.array(kind); a.frombytes(base64.b64decode(text)); return a
def color(c): return u.LinearColor(*c, 1)

def ground_material():
    m, new = asset('M_Ground', u.Material, u.MaterialFactoryNew())
    if new:  # colour of each ground type x how much of it is there, all added together
        total = None
        for i, (n, c) in enumerate(A['ground'].items()):
            w = mel.create_material_expression(m, u.MaterialExpressionLandscapeLayerSample, -900, i * 200); w.set_editor_property('parameter_name', n); w.set_editor_property('preview_weight', 1 if n == 'Grass' else 0)
            p = mel.create_material_expression(m, u.MaterialExpressionVectorParameter, -900, i * 200 + 80); p.set_editor_property('parameter_name', n + ' colour'); p.set_editor_property('default_value', color(c))
            x = mel.create_material_expression(m, u.MaterialExpressionMultiply, -600, i * 200); mel.connect_material_expressions(p, '', x, 'A'); mel.connect_material_expressions(w, '', x, 'B')
            if total: s = mel.create_material_expression(m, u.MaterialExpressionAdd, -300, i * 200); mel.connect_material_expressions(total, '', s, 'A'); mel.connect_material_expressions(x, '', s, 'B'); total = s
            else: total = x
        mel.connect_material_property(total, '', u.MaterialProperty.MP_BASE_COLOR)
        r = mel.create_material_expression(m, u.MaterialExpressionConstant, -300, -200); r.set_editor_property('r', .95); mel.connect_material_property(r, '', u.MaterialProperty.MP_ROUGHNESS)
        mel.recompile_material(m); lib.save_loaded_asset(m)
    return m

def look(name):  # one plain colour for each grey block
    m, new = asset('M_Block', u.Material, u.MaterialFactoryNew())
    if new:
        p = mel.create_material_expression(m, u.MaterialExpressionVectorParameter, -400, 0); p.set_editor_property('parameter_name', 'Colour'); mel.connect_material_property(p, '', u.MaterialProperty.MP_BASE_COLOR)
        mel.set_base_material_usage(m, u.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES); m.set_editor_property('two_sided', True); mel.recompile_material(m); lib.save_loaded_asset(m)
    i, _ = asset('MI_' + name, u.MaterialInstanceConstant, u.MaterialInstanceConstantFactoryNew()); mel.set_material_instance_parent(i, m); mel.set_material_instance_vector_parameter_value(i, 'Colour', color(A['types'][name]['colour'])); lib.save_loaded_asset(i); return i

def place(t, at):  # blocks stand on the ground and go 2 m into it, so a slope shows no gap
    x, y, z, turn, s, pitch = at; k = A['types'][t]; q = k.get('size')
    if q: s = [a * b for a, b in zip(s, q)]
    if q and t != 'water': deep = 0 if q[2] < 1 else 200; z += (s[2] * 100 - deep) / 2; s = [s[0], s[1], s[2] + deep / 100]
    return u.Transform(u.Vector(x, y, z), u.Rotator(roll=0, pitch=pitch, yaw=turn), u.Vector(*s))

def land():
    old = [l for l in lands.get_landscapes() if 'map:land' in [str(t) for t in l.tags]]; L = old[0] if old else None; px, py = D['parts']; ground = ground_material(); size = (D['w'], D['h'])
    if L:
        r = lands.get_landscape_resolution(L); at = L.get_actor_location()
        if (r.x, r.y) != size or (round(at.x), round(at.y)) != tuple(D['corner']): raise RuntimeError('The map has another size now. Delete the landscape "' + L.get_actor_label() + '" in Unreal and run this again. Changes on its layer "Hand" are lost then, so export them first if you need them.')
    else:
        L = lands.create_landscape(u.Vector(D['corner'][0] + px * 3150, D['corner'][1] + py * 3150, 0), u.Rotator(), u.Vector(100, 100, 100), u.IntPoint(px, py), 1, 63, ground)
        L.set_actor_label('Land'); L.tags = ['map:land']; L.get_edit_layers()[0].set_layer_name('Map'); L.create_edit_layer('Hand')
    names = [str(n) for n in L.get_target_layer_names()]
    lands.set_heightmap_data(L, 'Map', numbers('f', D['heights']).tolist())
    for n, w in D['ground'].items():
        p = f'{DIR}/{n}_LayerInfo'; info = lib.load_asset(p) if lib.does_asset_exist(p) else lands.create_target_layer_info(n, DIR); lib.save_loaded_asset(info)
        L.set_target_layer_info(n, info) if n in names else L.add_target_layer(n, info)
        lands.set_weightmap_data(L, 'Map', n, [v / 255 for v in base64.b64decode(w)] if w else [0.0] * (size[0] * size[1]))

def places():
    have = {str(t)[4:]: a for a in actors.get_all_level_actors() for t in a.tags if str(t).startswith('map:')}; have.pop('land', None)
    for o in D['items']:
        t, tr = o['type'], place(o['type'], o['at']); a = have.pop(o['id'], None) or actors.spawn_actor_from_class(u.StaticMeshActor, tr.translation)
        a.tags = ['map:' + o['id']]; a.set_actor_transform(tr, False, True); a.set_actor_label(o['name'] or t); a.set_folder_path('Map'); c = a.static_mesh_component; c.set_static_mesh(u.load_asset(A['types'][t]['asset']))
        if A['types'][t].get('size'): c.set_material(0, look(t))
        else: c.set_editor_property('override_materials', [])
    for a in have.values(): actors.destroy_actor(a)  # deleted on the map

def many():
    w = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
    for t, L in D['many'].items():
        f, _ = asset('F_' + t, u.FoliageType_InstancedStaticMesh, u.FoliageType_InstancedStaticMeshFactory()); u.InstancedFoliageActor.remove_all_instances(w, f)
        f.set_editor_property('mesh', u.load_asset(A['types'][t]['asset'])); f.set_editor_property('override_materials', [look(t)] if A['types'][t].get('size') else [])
        b = f.get_editor_property('body_instance'); b.set_editor_property('collision_profile_name', 'NoCollision' if t == 'water' else 'BlockAll'); f.set_editor_property('body_instance', b); lib.save_loaded_asset(f)
        if L: u.InstancedFoliageActor.add_instances(w, f, [place(t, x) for x in L])

def start():  # the start point of the map follows the map. A start point that you add yourself stays.
    x, y, z = D['start']; at = u.Vector(x, y, z + 150); all_ = [a for a in actors.get_all_level_actors() if isinstance(a, u.PlayerStart)]; own = [a for a in all_ if 'start:map' in [str(t) for t in a.tags]]
    if own: own[0].set_actor_location(at, False, True)
    elif not all_: a = actors.spawn_actor_from_class(u.PlayerStart, at, u.Rotator()); a.tags = ['start:map']

def first_light():
    def add(c, z, r=(0, 0, 0)): return actors.spawn_actor_from_class(c, u.Vector(0, 0, z), u.Rotator(*r))
    s = add(u.DirectionalLight, 30000, (0, -42, -50)); s.light_component.set_editor_property('atmosphere_sun_light', True); add(u.SkyAtmosphere, 0); k = add(u.SkyLight, 30000); k.light_component.set_editor_property('real_time_capture', True); add(u.ExponentialHeightFog, 0)

new = not lib.does_asset_exist(LEVEL)
if new: levels.new_level(LEVEL, False); first_light()
elif u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world().get_path_name().split('.')[0] != LEVEL: levels.load_level(LEVEL)
land(); places(); many(); start(); levels.save_current_level(); lib.save_directory(DIR, True)
print(LEVEL, 'made' if new else 'updated', len(D['items']), 'places')

def character():  # the game mode of this project, or of the Third Person template, if its character can walk
    own = re.search(r'/[\w/]+\.\w+', u.GameMapsSettings.get_game_maps_settings().get_editor_property('global_default_game_mode').export_text())
    for path in ([own[0]] if own else []) + ['/Game/ThirdPerson/Blueprints/BP_ThirdPersonGameMode.BP_ThirdPersonGameMode_C']:
        mode = u.load_class(None, path); pawn = mode and u.get_default_object(mode).get_editor_property('default_pawn_class')
        if pawn and isinstance(u.get_default_object(pawn), u.Character): return mode

def drop():  # puts the character at the start point and presses Play
    mode = character()
    if not mode: u.EditorDialog.show_message('map2land', 'This project has no character that can run. Add the Third Person template: Content Drawer, Add, Add Feature or Content Pack. Then run this again.', u.AppMsgType.OK); return
    w = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world(); w.get_world_settings().set_editor_property('default_game_mode', mode); levels.save_current_level(); levels.editor_request_begin_play()

if u.EditorDialog.show_message('map2land', 'The map is ready. Drop a character on it and run around now? Press Esc to stop.', u.AppMsgType.YES_NO, u.AppReturnType.NO) == u.AppReturnType.YES: drop()
