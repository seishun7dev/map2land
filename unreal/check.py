"""Runs inside the Unreal editor after import.py. Compares the open level with the map and changes nothing. The last value, report, is the result."""
import array, base64, json, math, os, unreal as u
D = json.load(open(os.path.dirname(os.path.abspath(__file__)) + '/out/map.json')); lands = u.get_editor_subsystem(u.LandscapeEditorSubsystem); w, h = D['w'], D['h']; X, Y = D['corner']
world = u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world(); L = [l for l in lands.get_landscapes() if 'map:land' in [str(t) for t in l.tags]][0]
want = array.array('f'); want.frombytes(base64.b64decode(D['heights'])); got = lands.get_heightmap_data(L, 'Map'); report = {'worst height difference, cm': round(max(abs(a - b) for a, b in zip(want, got)), 2)}
for n, t in D['ground'].items():
    if t: report['ground ' + n + ', worst difference of 1'] = round(max(abs(a / 255 - b) for a, b in zip(base64.b64decode(t), lands.get_weightmap_data(L, 'Map', n))), 3)
actors = {str(t)[4:]: a for a in u.get_editor_subsystem(u.EditorActorSubsystem).get_all_level_actors() for t in a.tags if str(t).startswith('map:')}; actors.pop('land')
report['places on map, in Unreal'] = [len(D['items']), len(actors)]; report['worst place difference, cm'] = round(max([math.hypot(actors[o['id']].get_actor_location().x - o['at'][0], actors[o['id']].get_actor_location().y - o['at'][1]) if o['id'] in actors else 9e9 for o in D['items']] or [0]), 1)
foliage = {}
for a in u.GameplayStatics.get_all_actors_of_class(world, u.InstancedFoliageActor):
    for c in a.get_components_by_class(u.InstancedStaticMeshComponent):
        n = c.get_material(0).get_name()[3:]; foliage[n] = foliage.get(n, 0) + c.get_instance_count()
report['trees and pieces on map, in Unreal'] = {t: [len(v), foliage.get(t, 0)] for t, v in D['many'].items()}
# Real collision: drop a line on the finished land every 2 to 4 m of each road, as the hero's feet would find it.
def floor(x, y):
    hit = u.SystemLibrary.line_trace_multi(world, u.Vector(x, y, 40000), u.Vector(x, y, -20000), u.TraceTypeQuery.TRACE_TYPE_QUERY1, False, [], u.DrawDebugTrace.NONE, True)
    for q in hit or []:
        t = q.to_tuple()
        if isinstance(t[9], u.Landscape) or 'Landscape' in str(t[10]): return t[5].z, math.degrees(math.acos(max(-1, min(1, t[7].z))))
    return 0 if hit else None  # 0: a stair or a building is on top of the land
report['roads: steepest on map, in Unreal, metres of floor over 44 degrees'] = {}; miss = 0
for r in D['roads']:
    P = [(x, y, floor(x, y)) for x, y in r['at']]; miss += sum(p[2] is None for p in P); P = [p for p in P if p[2]]; top = bad = 0
    for a, b in zip(P, P[1:]):
        d = math.hypot(a[0] - b[0], a[1] - b[1])
        if d > 50: top = max(top, math.degrees(math.atan(abs(a[2][0] - b[2][0]) / d))); bad += d / 100 if b[2][1] > 44 else 0
    report['roads: steepest on map, in Unreal, metres of floor over 44 degrees'][r['name']] = [r['map_steepest'], round(top), round(bad)]
report['road points with no floor'] = miss; print(json.dumps(report, indent=1))
