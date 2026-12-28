"""IFC files -> one JSON for the model view (../README.md, "Data").

    python ifc2rv.py --out model.json --name "Test house" A=architecture.ifc S=structure.ifc P=plumbing.ifc M=mechanical.ifc E=electrical.ifc
           [--second P=plumbing_2.ifc M=mechanical_2.ifc E=electrical_2.ifc] [--extra extra.json] [--join] [--prop unit=Study.CastInUnit size=Study.NominalSize id=Study.Id]

One file per trade; the letter in front of it is the discipline: A architecture, S structure, P plumbing, M mechanical, E electrical, FP fire protection.
--second  the same trades after coordination. An element with the same GlobalId in both gets both shapes, so that the route can move in the picture.
--extra   a JSON whose keys are laid over the result: grids, types, tests, clashes, schedule, sheets, cost, and "elements": {id: {fields}} for single elements.
--join    parts of an IfcElementAssembly get "join": the lines between them disappear, as between joined elements.
--prop    where a field stands in the property sets (PropertySet.Property).
Needs ifcopenshell only. Lengths are written in meters whatever the unit of the file is; the view turns them into feet.
"""
import argparse, json, math, re, sys
from collections import Counter
import ifcopenshell, ifcopenshell.geom
import ifcopenshell.util.element as ue, ifcopenshell.util.placement as up, ifcopenshell.util.unit as uu

CATEGORY = {  # IFC class -> the category name a Revit user knows
    'IfcWall': 'Walls', 'IfcWallStandardCase': 'Walls', 'IfcCurtainWall': 'Curtain Walls', 'IfcSlab': 'Floors', 'IfcRoof': 'Roofs', 'IfcCovering': 'Ceilings', 'IfcColumn': 'Structural Columns', 'IfcBeam': 'Structural Framing',
    'IfcMember': 'Structural Framing', 'IfcFooting': 'Structural Foundations', 'IfcPile': 'Structural Foundations', 'IfcPlate': 'Structural Connections', 'IfcReinforcingBar': 'Structural Rebar', 'IfcDoor': 'Doors', 'IfcWindow': 'Windows',
    'IfcStair': 'Stairs', 'IfcStairFlight': 'Stairs', 'IfcRailing': 'Railings', 'IfcFurniture': 'Furniture', 'IfcPipeSegment': 'Pipes', 'IfcPipeFitting': 'Pipe Fittings', 'IfcSanitaryTerminal': 'Plumbing Fixtures', 'IfcWasteTerminal': 'Plumbing Fixtures',
    'IfcDuctSegment': 'Ducts', 'IfcDuctFitting': 'Duct Fittings', 'IfcAirTerminal': 'Air Terminals', 'IfcFan': 'Mechanical Equipment', 'IfcBoiler': 'Mechanical Equipment', 'IfcUnitaryEquipment': 'Mechanical Equipment', 'IfcPump': 'Mechanical Equipment',
    'IfcCableCarrierSegment': 'Conduits', 'IfcCableCarrierFitting': 'Conduit Fittings', 'IfcOutlet': 'Electrical Fixtures', 'IfcJunctionBox': 'Electrical Fixtures', 'IfcSwitchingDevice': 'Lighting Devices', 'IfcLightFixture': 'Lighting Fixtures',
    'IfcElectricDistributionBoard': 'Electrical Equipment', 'IfcFireSuppressionTerminal': 'Sprinklers', 'IfcBuildingElementPart': 'Parts', 'IfcSolarDevice': 'Electrical Equipment', 'IfcBuildingElementProxy': 'Generic Models'}
SYSTEM = {  # PredefinedType of IfcDistributionSystem -> abbreviation on the tags
    'DOMESTICCOLDWATER': 'CW', 'DOMESTICHOTWATER': 'HW', 'WASTEWATER': 'SAN', 'SEWAGE': 'SAN', 'DRAINAGE': 'SAN', 'VENT': 'V', 'RAINWATER': 'ST', 'STORMWATER': 'ST', 'AIRCONDITIONING': 'SA', 'VENTILATION': 'SA', 'EXHAUST': 'EA', 'HEATING': 'HHW',
    'CHILLEDWATER': 'CHW', 'FIREPROTECTION': 'FP', 'ELECTRICAL': 'PWR', 'LIGHTING': 'LTG', 'DATA': 'LV', 'COMMUNICATION': 'LV', 'SIGNAL': 'LV', 'GAS': 'G'}
SYSNAME = [(r'\bsupply air|\boutdoor air|\bOA\b', 'SA'), (r'return air', 'RA'), (r'exhaust', 'EA'), (r'cold', 'CW'), (r'hot water return', 'HWR'), (r'hot', 'HW'), (r'\bvent\b(?!.*waste)', 'V'), (r'soil|waste|sanitary|drain', 'SAN'), (r'sprinkler|fire', 'FP'), (r'tray', 'CT'), (r'light', 'LTG'), (r'feeder|power|electric', 'PWR')]
NPS = [(21.3, '1/2"'), (26.7, '3/4"'), (33.4, '1"'), (42.2, '1 1/4"'), (48.3, '1 1/2"'), (60.3, '2"'), (73.0, '2 1/2"'), (88.9, '3"'), (114.3, '4"'), (141.3, '5"'), (168.3, '6"'), (219.1, '8"')]  # outside diameter (mm) of a pipe -> its trade size
R4 = lambda v: round(float(v), 4) + 0.0


def vec(m, p, w=1.0):
    p = list(p) + [0.0] * (3 - len(p)); return [sum(m[r][c] * p[c] for c in range(3)) + m[r][3] * w for r in range(3)]


def corners(points, tol=1e-6):  # drops doubled points and points in the middle of a straight run
    out = []
    for p in points:
        if out and math.dist(out[-1], p) < tol: continue
        out.append(p)
    i = 1
    while i < len(out) - 1:
        a, b, c = out[i - 1], out[i], out[i + 1]; u = [b[k] - a[k] for k in range(3)]; v = [c[k] - b[k] for k in range(3)]; lu, lv = math.hypot(*u), math.hypot(*v)
        if sum(x * y for x, y in zip(u, v)) / (lu * lv) > 1 - 1e-7: out.pop(i)
        else: i += 1
    return out


class Reader:
    def __init__(self, path):
        self.f = ifcopenshell.open(path); self.scale = uu.calculate_unit_scale(self.f)
        s = self.geo = ifcopenshell.geom.settings(); s.set('use-world-coords', True)

    def placement(self, e):
        return up.get_local_placement(e.ObjectPlacement) if e.ObjectPlacement else [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]

    def swept(self, item, M):
        """an extruded or swept solid -> a small shape: b box, t tube, p prism; None: take the mesh"""
        k = self.scale
        if item.is_a('IfcSweptDiskSolid'):
            d = item.Directrix; pts, R = [], None
            if d.is_a('IfcPolyline'): pts = [list(p.Coordinates) for p in d.Points]
            elif d.is_a('IfcIndexedPolyCurve'):
                P = [list(p) for p in d.Points.CoordList]
                if not d.Segments: pts = P
                else:
                    seg = [[P[i - 1] for i in s.wrappedValue] for s in d.Segments]
                    for n, s in enumerate(seg):
                        if len(s) == 2 or not 0 < n < len(seg) - 1 or len(seg[n - 1]) != 2 or len(seg[n + 1]) != 2:  # a line, or an arc without lines on both sides
                            if not pts: pts.append(s[0])
                            pts += s[1:]; continue
                        a, b = seg[n - 1]; u = [b[i] - a[i] for i in range(3)]; lu = math.hypot(*u); u = [x / lu for x in u]; c, e = seg[n + 1]; v = [e[i] - c[i] for i in range(3)]; lv = math.hypot(*v); v = [x / lv for x in v]
                        chord = math.dist(s[0], s[2]); cos = max(-1, min(1, sum(x * y for x, y in zip(u, v)))); half = math.acos(cos) / 2; reach = chord / (2 * math.cos(half)); R = R or reach / math.tan(half)
                        pts[-1] = [s[0][i] + u[i] * reach for i in range(3)] if math.dist(pts[-1], s[0]) < 1e-6 else pts[-1]  # the bend becomes one corner
            else: return None
            pts = corners([vec(M, p) for p in pts]); return {'t': [[R4(v * k) for v in p] for p in pts], 'r': R4(item.Radius * k), **({'R': R4(R * k)} if R else {})}
        if not item.is_a('IfcExtrudedAreaSolid'): return None
        A, prof = M @ up.get_axis2placement(item.Position) if item.Position else M, item.SweptArea
        if prof.is_a() not in ('IfcRectangleProfileDef', 'IfcCircleProfileDef', 'IfcCircleHollowProfileDef', 'IfcIShapeProfileDef', 'IfcArbitraryClosedProfileDef'): return None
        d = [x * item.Depth for x in item.ExtrudedDirection.DirectionRatios]
        if getattr(prof, 'Position', None):
            P2 = up.get_axis2placement(prof.Position)
            if P2.shape[0] == 3: import numpy as np; Q = np.eye(4); Q[:2, :2] = P2[:2, :2]; Q[:2, 3] = P2[:2, 2]; P2 = Q  # older versions give a 3 x 3 for 2D
        else: P2 = None
        into = lambda p: vec(A, vec(P2, p) if P2 is not None else p)
        if prof.is_a('IfcCircleProfileDef'):  # the hollow one is a subtype
            a = into((0, 0)); w = vec(A, d, 0.0); hollow = {'w': R4(prof.WallThickness * k)} if prof.is_a('IfcCircleHollowProfileDef') else {}
            return {'t': [[R4(v * k) for v in a], [R4((v + x) * k) for v, x in zip(a, w)]], 'r': R4(prof.Radius * k), **hollow}
        if prof.is_a('IfcRectangleProfileDef'): x, y = prof.XDim / 2, prof.YDim / 2; ring = [(-x, -y), (x, -y), (x, y), (-x, y)]
        elif prof.is_a('IfcIShapeProfileDef'):  # rolled beam; the small radius between web and flange is left out
            x, y, w2 = prof.OverallWidth / 2, prof.OverallDepth / 2, prof.WebThickness / 2; f2 = y - prof.FlangeThickness; ring = [(-x, -y), (x, -y), (x, -f2), (w2, -f2), (w2, f2), (x, f2), (x, y), (-x, y), (-x, f2), (-w2, f2), (-w2, -f2), (-x, -f2)]
        else:
            c = prof.OuterCurve
            if c.is_a('IfcPolyline'): ring = [tuple(p.Coordinates) for p in c.Points]
            elif c.is_a('IfcIndexedPolyCurve') and (not c.Segments or all(s.is_a('IfcLineIndex') for s in c.Segments)): ring = [tuple(p) for p in c.Points.CoordList]
            else: return None
            if math.dist(ring[0], ring[-1]) < 1e-9: ring = ring[:-1]
        P = [into(p) for p in ring]; w = vec(A, d, 0.0)
        if len(P) == 4:
            ext = [[f([p[i] for p in P] + [p[i] + w[i] for p in P]) for f in (min, max)] for i in range(3)]; vol = abs((ext[0][1] - ext[0][0]) * (ext[1][1] - ext[1][0]) * (ext[2][1] - ext[2][0]))
            u, v = [P[1][i] - P[0][i] for i in range(3)], [P[3][i] - P[0][i] for i in range(3)]; own = abs(sum(w[i] * (u[(i + 1) % 3] * v[(i + 2) % 3] - u[(i + 2) % 3] * v[(i + 1) % 3]) for i in range(3)))
            if vol and abs(own / vol - 1) < 1e-4: return {'b': [[R4(ext[i][j] * k) for i in range(3) for j in range(2)]]}  # stands square to the axes: six numbers
        return {'p': [[R4(v * k) for v in p] for p in P], 'v': [R4(v * k) for v in w]}

    def body(self, e):
        reps = [r for r in (e.Representation.Representations if e.Representation else []) if r.RepresentationIdentifier in ('Body', 'Facetation', None)]
        return [i for r in reps for i in r.Items]

    def shapes(self, e):
        items, M = self.body(e), self.placement(e)
        if not items: return None
        out = [self.swept(i, M) for i in items]; holes = [r.RelatedOpeningElement for r in getattr(e, 'HasOpenings', None) or []]
        if all(out):
            if not holes: return out
            cut = [self.swept(i, self.placement(h)) for h in holes for i in self.body(h)]
            if all(cut) and all('b' in s for s in out + cut): return [{'b': [q for s in out for q in s['b']], 'v': [q for s in cut for q in s['b']]}]
        try: g = ifcopenshell.geom.create_shape(self.geo, e).geometry
        except RuntimeError as err: print('no geometry:', e, err, file=sys.stderr); return None
        V, seen, back = g.verts, {}, []
        for i in range(0, len(V), 3): p = (R4(V[i]), R4(V[i + 1]), R4(V[i + 2])); back.append(seen.setdefault(p, len(seen)))  # world coordinates come in meters
        F = [back[i] for i in g.faces]; F = [F[i:i + 3] for i in range(0, len(F), 3)]; F = [t for t in F if len(set(t)) == 3]
        return [{'m': [c for p in seen for c in p], 'i': [i for t in F for i in t]}]


def level_of(e):
    while e:
        c = ue.get_container(e)
        if c and c.is_a('IfcBuildingStorey'): return c.Name
        e = ue.get_aggregate(e)
    return None


def system_of(e, category):
    names = []
    for r in getattr(e, 'HasAssignments', None) or []:
        if not r.is_a('IfcRelAssignsToGroup'): continue
        g = r.RelatingGroup
        if g.is_a('IfcDistributionSystem') and g.PredefinedType == 'WASTEWATER' and re.search(r'^vent', g.Name or '', re.I): return 'V', g.Name
        if g.is_a('IfcDistributionSystem') and SYSTEM.get(g.PredefinedType): return SYSTEM[g.PredefinedType], g.Name
        if g.is_a('IfcSystem'): names.append(g.Name or '')
    if category in ('Pipes', 'Pipe Fittings', 'Ducts', 'Duct Fittings', 'Conduits', 'Conduit Fittings', 'Cable Trays', 'Air Terminals', 'Sprinklers'):
        for n in names + [e.Name or '']:
            for pattern, code in SYSNAME:
                if re.search(pattern, n, re.I): return code, n
    return None, None


def read(disc, path, props, join):
    R = Reader(path); out = []
    for e in R.f.by_type('IfcElement'):
        if e.is_a('IfcFeatureElement') or not e.Representation: continue
        S = R.shapes(e)
        if not S: continue
        ps = ue.get_psets(e); at = lambda key: next((ps[a][b] for a, b in [key.split('.', 1)] if a in ps and b in ps[a]), None); cat = CATEGORY.get(e.is_a(), e.is_a()[3:]); code, _ = system_of(e, cat); mat = ue.get_material(e, should_skip_usage=True)
        q = {'id': e.GlobalId, 'guid': e.GlobalId, 'name': e.Name or cat, 'cat': cat, 'disc': disc}
        if code: q['sys'] = code
        lv = level_of(e); kind = ue.get_type(e); whole = ue.get_aggregate(e)
        if lv: q['level'] = lv
        if kind is not None and kind.Name: q['type'] = kind.Name
        if mat is not None and getattr(mat, 'Name', None): q['mat'] = mat.Name
        if whole is not None and whole.is_a('IfcElementAssembly'): q['unit'] = whole.Name; q.update({'join': whole.Name} if join else {})
        for field, key in props.items():
            v = at(key)
            if v not in (None, '', 'none'): q[field] = v
        t = next((s for s in S if 't' in s), None)
        if t and 'size' not in q and cat == 'Pipes': d = t['r'] * 2000; q['size'] = next((n for od, n in NPS if abs(od - d) < 1.2), f'{round(d / 25.4 * 8) / 8:g}"')
        q['s'] = S; out.append(q)
    storeys = [{'name': s.Name, 'z': R4((s.Elevation if s.Elevation is not None else R.placement(s)[2][3]) * R.scale)} for s in R.f.by_type('IfcBuildingStorey')]; grids = []
    for g in R.f.by_type('IfcGrid'):
        M = R.placement(g)
        for ax in list(g.UAxes) + list(g.VAxes) + list(g.WAxes or []):
            c = ax.AxisCurve
            if c.is_a('IfcPolyline'): P = [vec(M, p.Coordinates) for p in (c.Points[0], c.Points[-1])]
            elif c.is_a('IfcIndexedPolyCurve'): P = [vec(M, c.Points.CoordList[i]) for i in (0, -1)]
            elif c.is_a('IfcTrimmedCurve') and all(t[0].is_a('IfcCartesianPoint') for t in (c.Trim1, c.Trim2)): P = [vec(M, t[0].Coordinates) for t in (c.Trim1, c.Trim2)]
            else: print('grid axis without two ends left out:', ax.AxisTag, file=sys.stderr); continue
            grids.append({'name': ax.AxisTag, 'a': [R4(v * R.scale) for v in P[0][:2]], 'b': [R4(v * R.scale) for v in P[1][:2]]})
    return out, storeys, grids


def pairs(items): return dict(i.split('=', 1) for i in items or [])


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('files', nargs='+'); ap.add_argument('--out', required=True); ap.add_argument('--name', default='Model'); ap.add_argument('--second', nargs='*'); ap.add_argument('--extra'); ap.add_argument('--join', action='store_true'); ap.add_argument('--prop', nargs='*')
    a = ap.parse_args(); props, out, levels, grids, files = pairs(a.prop), [], [], [], []
    for disc, path in pairs(a.files).items():
        el, st, gr = read(disc, path, props, a.join); out += el; files.append({'disc': disc, 'file': path.replace('\\', '/').split('/')[-1], 'count': len(el)}); levels += [s for s in st if s['name'] not in {q['name'] for q in levels}]; grids += [g for g in gr if g['name'] not in {q['name'] for q in grids}]
    by = {q['guid']: q for q in out}; moved = added = 0; seen2 = set(); second = pairs(a.second)
    for disc, path in second.items():
        for q in read(disc, path, props, a.join)[0]:
            seen2.add(q['guid']); o = by.get(q['guid'])
            if o is None: q['only'] = 2; out.append(q); by[q['guid']] = q; added += 1
            elif o['s'] != q['s']: o['s2'] = q['s']; moved += 1
    if second:
        for q in out:
            if q['disc'] in second and q['guid'] not in seen2: q['only'] = 1  # taken out in the second design
    ids = Counter(q['id'] for q in out); [q.update(id=q['guid']) for q in out if ids[q['id']] > 1]
    data = {'format': 'revitview/1', 'name': a.name, 'unit': 'm', 'files': files, 'levels': sorted(levels, key=lambda s: s['z']), 'grids': grids, 'elements': out}
    if a.extra:
        x = json.load(open(a.extra, encoding='utf8')); own = {q['id']: q for q in out}
        for k, v in x.pop('elements', {}).items():
            if k in own: own[k].update(v)
        data.update(x)
    for q in out:
        if q['guid'] == q['id']: del q['guid']
    json.dump(data, open(a.out, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    kinds = Counter(k for q in out for s in q['s'] for k in ('b', 't', 'p', 'm') if k in s); print(f'{len(out)} elements, {moved} with a second route, {added} new in the second set, shapes {dict(kinds)}, {len(data["levels"])} levels, {len(data["grids"])} grid lines -> {a.out}')
