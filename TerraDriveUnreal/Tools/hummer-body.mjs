// Native refinement fork; preserved browser source is unchanged.
import {panelJoint} from './coachwork-craft.mjs';
import {floorPressing} from './formed-floor.mjs';
import {instrumentDisplay} from './cabin-controls.mjs';
import {hummerSignature,hummerProjector,hummerGate,hummerSides,hummerMirror} from './hummer-trim.mjs';
/**
 * Original MY24 GMC HUMMER EV SUV exterior, constructed from GMC's dimensioned
 * side elevation and published photographs. This is not imported OEM CAD.
 * Coordinates: ground datum Y=0, axle midpoint Z=0, nose +Z, driver side +X.
 */
export const HUMMER_MODEL_VERSION = '1.17.0';

export function buildNativeHummer(view, geometry) {
  const { THREE, clamp, v3, finish, box, roundedBox, cylinder, panel, polygon, surface,
    interpolate, perforatedFace, curvedLine, roundedOutline, windowPanel, profile, line } = geometry;
  const g = view.body, m = view.materials, spec = view.spec;
  const wb = spec.wheelbase, frontAxle = wb / 2, rearAxle = -wb / 2;
  const bumperFront = frontAxle + .88138, nose = bumperFront - .168, tail = bumperFront - 4.99872;
  const half = 1.018, outer = 2.1971 / 2, roofHalf = .963, roofTop = 1.948;
  const belt = 1.421, bottom = .497, roofFront = .568, roofRear = -2.335;
  m.rim.color.set('#252b2e'); m.rim.metalness = .72; m.rim.roughness = .34;
  m.hardtop.dispose();
  m.hardtop = new THREE.MeshPhysicalMaterial({color:'#151b21',roughness:.66,metalness:0,
    specularIntensity:.24,clearcoat:.12,clearcoatRoughness:.30,side:THREE.DoubleSide});
  m.hummerAccent = m.satinMetal.clone(); m.hummerAccent.color.set('#b4b7b5'); m.hummerAccent.roughness = .35;
  m.hummerInteriorAccent = m.interior.clone(); m.hummerInteriorAccent.color.set('#a39b8a'); m.hummerInteriorAccent.userData.vehicleInterior = true;
  const accent = m.hummerAccent;

  // Crowned continuous skin and pronounced chamfered wheel apertures. Hummer
  // openings have a flat upper ledge, unlike the circular Jeep/Bronco arches.
  const stations = [[tail, .956, 1.371], [tail + .13, 1.011, 1.421], [-1.68, 1.018, 1.421],
    [-.20, 1.017, 1.421], [.93, 1.018, 1.438], [1.22, 1.010, 1.449], [2.11, 1.008, 1.371], [nose, .966, 1.302]];
  const archHeight = dz => {
    const a = Math.abs(dz);
    if (a >= .647) return bottom;
    if (a <= .347) return 1.078;
    if (a <= .451) return THREE.MathUtils.lerp(1.078, .964, (a - .347) / .104);
    return THREE.MathUtils.lerp(.964, .499, (a - .451) / .196);
  };
  const lowAt = z => Math.max(bottom, archHeight(z - frontAxle), archHeight(z - rearAxle),
    bottom + .199 * (1 - THREE.MathUtils.smoothstep(z,tail+.175,tail+.30)),
    bottom + .520 * THREE.MathUtils.smoothstep(z, frontAxle + .43, nose - .10));
  const sideX = (y, z) => {
    const t = clamp((y - bottom) / (interpolate(stations, z, 2) - bottom), 0, 1);
    const bodyWidth = interpolate(stations, z, 1);
    const door = THREE.MathUtils.smoothstep(z, -1.14, -.92) * (1 - THREE.MathUtils.smoothstep(z, .84, 1.06));
    const panel = THREE.MathUtils.smoothstep(y, .527, .622) * (1 - THREE.MathUtils.smoothstep(y, 1.30, 1.402));
    // The doors sit within pronounced front and rear stamped haunches. A
    // broad, shallow dishing and the swept rear shoulder break up a flat slab;
    // these are contours in the skin, not trim lines laid over it.
    const rearEdge = -.980 - .154 * THREE.MathUtils.smoothstep(y, .64, 1.25);
    const rearHaunch = .021 * Math.exp(-(((z - rearEdge + .070) / .165) ** 2)) * panel;
    const frontHaunch = .016 * Math.exp(-(((z - 1.078) / .165) ** 2)) * panel;
    // The 3X SUV has broad stamped ledges above both chamfered openings.
    // The larger rear ledge rises off the sill into the quarter, with the
    // adjoining door skin drawn down close to the step.
    const shoulders=Math.exp(-(((y-1.205)/.138)**2))*panel*(
      .029*Math.exp(-(((z-rearAxle-.030)/.391)**4))+
      .017*Math.exp(-(((z-frontAxle+.018)/.355)**4)));
    const waist = -.020 * Math.exp(-(((y - .752) / .091) ** 2)) * door;
    const pullCups=[.008,-.909].reduce((sum,centre)=>sum+.009*Math.exp(-(((z-centre)/.115)**4+((y-1.273)/.034)**4)),0);
    return bodyWidth - .034 * (1 - t) + .020 * Math.sin(t * Math.PI) - .019 * Math.exp(-(((t - .22) / .085) ** 2))
      - .012 * door * panel + rearHaunch + frontHaunch + shoulders + waist-pullCups;
  };
  // Carry the plan sweep of the light bar into the sheet instead of
  // leaving the side wall projecting beyond the turn indicator.
  const leadingEdge=z=>z-.051*THREE.MathUtils.smoothstep(z,nose-.210,nose);
  const sideColumns=220, sideRows=64;
  let sideSkin;
  for (const side of [-1, 1]) {
    const skin = surface(g, m.paint, sideColumns, sideRows, (u, v) => {
      const z = THREE.MathUtils.lerp(tail, nose, u), y = THREE.MathUtils.lerp(lowAt(z), interpolate(stations, z, 2), v);
      return [side * sideX(y, z), y, leadingEdge(z)];
    }, side > 0);
    if (side > 0) sideSkin = skin.geometry.attributes.position;
    // Narrow top shoulders leave a real cabin aperture between the body sides.
    surface(g, m.paint, 140, 10, (u, v) => {
      const z = THREE.MathUtils.lerp(tail, nose, u), y = interpolate(stations, z, 2), w = interpolate(stations, z, 1);
      return [side * THREE.MathUtils.lerp(.933, w, v), y + .018 * Math.sin(v * Math.PI), leadingEdge(z)];
    }, side < 0);
  }
  // Project fine shut lines onto the actual triangulated side, rather than
  // its analytic ideal. At a shallow pressing those surfaces differ enough
  // for a nominal 2 mm line offset to disappear into the sheet intermittently.
  const sheetX = (y, z) => {
    const column = clamp(Math.floor((z - tail) / (nose - tail) * sideColumns), 0, sideColumns-1);
    for (let row = 0; row < sideRows; row++) {
      const a = row * (sideColumns+1) + column, b = a + 1, c = a + sideColumns+1, d = c + 1;
      for (const ids of [[a, b, c], [b, d, c]]) {
        const [ia, ib, ic] = ids, az = sideSkin.getZ(ia), ay = sideSkin.getY(ia);
        const bz = sideSkin.getZ(ib), by = sideSkin.getY(ib), cz = sideSkin.getZ(ic), cy = sideSkin.getY(ic);
        const den = (by - cy) * (az - cz) + (cz - bz) * (ay - cy);
        const wa = ((by - cy) * (z - cz) + (cz - bz) * (y - cy)) / den;
        const wb = ((cy - ay) * (z - cz) + (az - cz) * (y - cy)) / den, wc = 1 - wa - wb;
        if (Math.min(wa, wb, wc) >= -1e-5) return wa * sideSkin.getX(ia) + wb * sideSkin.getX(ib) + wc * sideSkin.getX(ic);
      }
    }
    return sideX(y, z);
  };
  for (const [z, flip] of [[tail, true]]) {
    surface(g, m.paint, 44, 12, (u, v) => {
      const xx = u * 2 - 1, y = THREE.MathUtils.lerp(z > 0 ? 1.048 : lowAt(z), interpolate(stations, z, 2), v);
      return [xx * sideX(y, z), y, z - Math.sign(z) * .039 * Math.abs(xx) ** 5];
    }, flip);
  }

  const hoodPoint = (u, v) => {
    const x = (u * 2 - 1) * THREE.MathUtils.lerp(.941, .960, v), z = THREE.MathUtils.lerp(.928, nose - .012, v);
    const fade = THREE.MathUtils.smoothstep(v, 0, .16) * (1 - THREE.MathUtils.smoothstep(v, .84, 1));
    const ridgeX=THREE.MathUtils.lerp(.676,.752,v);
    const shoulder = .046 * Math.exp(-(((Math.abs(x) - ridgeX) / .086) ** 2)) * fade;
    // The twin crests taper forward around a broad shallow central well.
    // Their rolled, pressed transitions now remain visible in reflections.
    const centerDish = -.020 * Math.exp(-((x / .56) ** 6)) * Math.sin(v * Math.PI) ** 2
      +.002*Math.exp(-((x/.32)**4))*fade;
    const y = THREE.MathUtils.lerp(1.462, 1.318, v) + .023 * (1 - (x / .97) ** 2) + shoulder + centerDish;
    return [x, y, z];
  };
  const hoodXZ=(x,z)=>hoodPoint((x/THREE.MathUtils.lerp(.941,.960,(z-.928)/(nose-.012-.928))+1)/2,(z-.928)/(nose-.012-.928));
  const hoodOutline=[...Array.from({length:61},(_,i)=>hoodPoint(1,i/60)),...Array.from({length:61},(_,i)=>hoodPoint(0,1-i/60))].map(([x,y,z])=>[x,z]);
  const vents=[-1,1].map(side=>roundedOutline([[side*.754-.106,.985,0],[side*.754+.106,.985,0],[side*.754+.106,1.091,0],[side*.754-.106,1.091,0]],.018,8).map(([x,z])=>[x,z]));
  const bonnet=perforatedFace(g,m.paint,hoodOutline,vents,hoodXZ,.033),bp=bonnet.geometry.attributes.position,bn=bonnet.geometry.attributes.normal,bi=bonnet.geometry.index.array;
  for(let i=0;i<bi.length;i+=3)[bi[i+1],bi[i+2]]=[bi[i+2],bi[i+1]];
  for(let i=0;i<bp.count;i++){
    const x=bp.getX(i),z=bp.getZ(i),e=.0002,dx=(hoodXZ(x+e,z)[1]-hoodXZ(x-e,z)[1])/(e*2),dz=(hoodXZ(x,z+e)[1]-hoodXZ(x,z-e)[1])/(e*2),normal=v3(-dx,1,-dz).normalize();bn.setXYZ(i,normal.x,normal.y,normal.z);
  }
  bonnet.name='hummer-pressed-bonnet-cooling-apertures';
  for (const side of [-1, 1]) {
    curvedLine(g, m.dark, Array.from({ length: 49 }, (_, i) => {
      const p = hoodPoint(side > 0 ? 1 : 0, i / 48); return [p[0], p[1] + .0014, p[2]];
    }), .0021);
    // Vent reveals and individual vanes sit down in the real aperture; an
    // unbroken hood with a black slab on it gave no physical cavity.
    const opening=vents[side>0?1:0],inner=opening.map(([x,z])=>[THREE.MathUtils.lerp(x,side*.754,.08),THREE.MathUtils.lerp(z,1.038,.10)]),vertices=[],indices=[];
    for(const [j,loop]of [opening,inner].entries())for(const [x,z]of loop){const p=hoodXZ(x,z);vertices.push(p[0],p[1]-(j?.017:.0003),p[2]);}
    for(let i=0;i<opening.length;i++){const k=opening.length,j=(i+1)%k;indices.push(i,j,i+k,j,j+k,i+k);}
    const reveal=new THREE.BufferGeometry();reveal.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));reveal.setIndex(indices);reveal.computeVertexNormals();finish(new THREE.Mesh(reveal,m.black),g);
    const back=perforatedFace(g,m.black,inner,[],(x,z)=>{const p=hoodXZ(x,z);p[1]-=.020;return p;},.030);
    const ii=back.geometry.index.array;for(let i=0;i<ii.length;i+=3)[ii[i+1],ii[i+2]]=[ii[i+2],ii[i+1]];back.geometry.computeVertexNormals();
    for(let i=0;i<6;i++)surface(g,m.grille,4,9,(u,v)=>{
      const x=side*.754-.087+i*.035+(u-.5)*.010,z=THREE.MathUtils.lerp(.998,1.078,v),p=hoodXZ(x,z);
      return [p[0],p[1]-.008+.002*Math.sin(u*Math.PI),p[2]];
    },true);
  }
  curvedLine(g, m.dark, Array.from({ length: 55 }, (_, i) => {
    const p = hoodPoint(i / 54, 1); return [p[0], p[1] + .001, p[2] + .001];
  }), .0020);

  // One curved front sheet surrounds the actual recessed signature aperture.
  // The lamp cells follow that sheet instead of standing on square stacked
  // housings above an uninterrupted painted cap.
  const roundedXY = (points, radius = .028) => roundedOutline(points.map(([x, y]) => [x, y, 0]), radius, 7).map(([x, y]) => [x, y]);
  const denseXY = points => {
    const result = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .035));
      for (let j = 0; j < steps; j++) result.push([THREE.MathUtils.lerp(a[0], b[0], j / steps), THREE.MathUtils.lerp(a[1], b[1], j / steps)]);
    }
    return result;
  };
  const insetOpening = (outline, sample, depth, inset = .06, edgeMaterial = m.black, backing = m.glossBlack) => {
    const contour = denseXY(outline), center = contour.reduce((sum, p) => [sum[0] + p[0], sum[1] + p[1]], [0, 0]).map(value => value / contour.length);
    const inner = contour.map(([x, y]) => [THREE.MathUtils.lerp(x, center[0], inset), THREE.MathUtils.lerp(y, center[1], inset)]);
    surface(g, edgeMaterial, contour.length, 7, (u, v) => {
      const i = Math.round(u * contour.length) % contour.length, a = contour[i], b = inner[i];
      const p = sample(THREE.MathUtils.lerp(a[0], b[0], v), THREE.MathUtils.lerp(a[1], b[1], v));
      p[2] -= depth * (.5 - .5 * Math.cos(v * Math.PI)); return p;
    });
    perforatedFace(g, backing, inner, [], (x, y) => { const p = sample(x, y); p[2] -= depth; return p; }, .045);
    return inner;
  };
  const face = (x, y) => [x, y, nose + .014 - .068 * (Math.abs(x) / 1.010) ** 4];
  const faceOuter = roundedXY([[-.959, 1.033], [.959, 1.033], [.994, 1.247], [.960, 1.320], [.5, 1.335], [0, 1.341], [-.5, 1.335], [-.960, 1.320], [-.994, 1.247]], .015);
  const signature = roundedXY([[-.907, 1.134], [.907, 1.134], [.967, 1.185], [.971, 1.292], [.950, 1.311], [-.950, 1.311], [-.971, 1.292], [-.967, 1.185]], .024);
  perforatedFace(g, m.paint, faceOuter, [signature], face, .040).name = 'hummer-formed-front-fascia';
  insetOpening(signature, face, .016, .018, m.glossBlack, m.glossBlack);
  hummerSignature(g,m,geometry,face);

  // The molded bumper has inset lamp and air openings and a continuous swept
  // outer corner. A formed center skid rolls down and back below the hooks.
  // The center is open below the cooling mouth: the separate formed metal
  // skid occupies that cutout. An uninterrupted black face hid the real skid
  // almost completely, producing a deep featureless bumper in frontal views.
  const bumperOutline = roundedXY([[-1.081, .667], [-.891, .549], [-.633, .500], [-.604, .813], [.604, .813], [.633, .500], [.891, .549], [1.081, .667], [1.076, .994], [.998, 1.059], [.685, 1.065], [0, 1.047], [-.685, 1.065], [-.998, 1.059], [-1.076, .994]], .020);
  const bumperFace = (x, y) => [x, y, nose + .112 - .244 * (Math.abs(x) / 1.095) ** 4 - .034 * (1 - clamp((y - .49) / .57, 0, 1)) ** 2];
  const lowerAir = roundedXY([[-.646, .824], [.646, .824], [.675, .982], [-.675, .982]], .027);
  const lowerLamps = [-1, 1].map(side => roundedXY([[side * .720, .885], [side * .966, .889], [side * .985, .995], [side * .734, .992]], .022));
  perforatedFace(g, m.black, bumperOutline, [lowerAir, ...lowerLamps], bumperFace, .042).name = 'hummer-sculpted-bumper-openings';
  const bumperContour = denseXY(bumperOutline);
  surface(g, m.black, bumperContour.length, 10, (u, v) => {
    const [x, y] = bumperContour[Math.round(u * bumperContour.length) % bumperContour.length], p = bumperFace(x, y);
    return [x * (1 - .024 * Math.sin(v * Math.PI / 2)), y + .010 * Math.sin(v * Math.PI), THREE.MathUtils.lerp(p[2],nose-.263+.066*THREE.MathUtils.smoothstep(Math.abs(x),.361,.675),v)];
  },true);
  insetOpening(lowerAir, bumperFace, .072, .065, m.grille, m.black);
  for (const y of [.851, .886, .921, .953]) surface(g, m.grille, 64, 3, (u, v) => {
    const x = (u * 2 - 1) * .622, p = bumperFace(x, y + (v - .5) * .010); p[2] -= .030 + .004 * Math.sin(v * Math.PI); return p;
  });
  for (const [index, side] of [-1, 1].entries()) {
    const inner = insetOpening(lowerLamps[index], bumperFace, .052, .068, m.black, m.dark);
    hummerProjector(g,m,side,bumperFace);
    perforatedFace(g, m.lens, inner, [], (x, y) => { const p = bumperFace(x, y); p[2] -= .007; return p; }, .025);
  }
  const skidSection = [[.00, .818, nose + .103], [.16, .783, nose + .126], [.48, .635, nose + .085], [.72, .525, nose - .055], [1.00, .431, nose - .312]];
  surface(g, accent, 42, 30, (u, v) => {
    const x = (u * 2 - 1) * (.579 - .069 * v), y = interpolate(skidSection, v, 1), z = interpolate(skidSection, v, 2);
    return [x, y - .011 * (Math.abs(x) / .579) ** 4, z - .019 * (x / .579) ** 2];
  },true).name = 'hummer-formed-front-skid';
  for(const side of [-1,1]){
    curvedLine(g,m.dark,[[side*.574,.806,nose+.106],[side*.554,.665,nose+.102],[side*.516,.510,nose-.088],[side*.497,.437,nose-.293]],.0031);
    for(const y of [.569,.790])cylinder(g,m.dark,side*.272,y,nose+(y>.70?.124:.012),.006,.004,'z',6);
  }
  for (const side of [-1, 1]) {
    const hookOutline = roundedXY([[side * .391, .620], [side * .596, .620], [side * .583, .787], [side * .413, .787]], .021);
    const hookFace = (x, y) => [x, y, nose + .151 - .033 * (Math.abs(x) / .60) ** 4];
    // A recessed, open recovery eye sits inside its molded bezel. The old
    // projecting cubes obscured the skid instead of reading as hook pockets.
    const eye = roundedXY([[side * .443, .661], [side * .545, .661], [side * .541, .751], [side * .447, .751]], .020);
    perforatedFace(g, m.dark, hookOutline, [eye], hookFace, .030);
    insetOpening(eye, hookFace, .039, .14, m.black, m.black);
    curvedLine(g, m.black, denseXY(eye).map(([x, y]) => [x, y, hookFace(x, y)[2] + .007]), .009, true);
  }

  // Cabin belt, chamfered A/C pillars and dark floating roof. Side glass is
  // recessed in separate metal reveals; no opaque box fills the cabin.
  const roofY = x => roofTop - .035 * (Math.abs(x) / roofHalf) ** 8 + .009 * (1 - (x / roofHalf) ** 2);
  surface(g, m.hardtop, 48, 50, (u, v) => {
    const z = THREE.MathUtils.lerp(roofRear, roofFront, v), x = (u * 2 - 1) * roofHalf;
    return [x, roofY(x) - .014 * (Math.abs((z+.86)/1.45)) ** 8, z];
  }, true);
  // Closed roof headers bridge the roof edge to the inset glazing. The
  // windshield and rear glass sit below the roof skin, not in open sky gaps.
  for(const rear of [false,true])surface(g,m.glossBlack,48,8,(u,v)=>{
    const x=(u*2-1)*.955,y=THREE.MathUtils.lerp(roofTop-.009,roofTop-.068,v);
    const z=rear?THREE.MathUtils.lerp(roofRear+.016,roofRear-.047,v):THREE.MathUtils.lerp(roofFront-.020,.607,v);
    return [x,y-.016*(Math.abs(x)/.955)**6,z];
  },!rear);
  // T-seals across the four removable panels seat directly into the crown.
  const panelTop=(x,z)=>[x,roofY(x)-.014*(Math.abs((z+.86)/1.45))**8+.001,z];
  const samples=(n,p)=>Array.from({length:n+1},(_,i)=>p(i/n));
  for(const z of [.459,-.295,-1.171])
    curvedLine(g,m.black,samples(62,u=>panelTop((2*u-1)*roofHalf,z)),.004);
  curvedLine(g,m.black,samples(52,u=>panelTop(0,-1.171+u*1.630)),.005);
  for (const side of [-1, 1]) {
    surface(g, m.hardtop, 64, 10, (u, v) => {
      const z = THREE.MathUtils.lerp(roofRear, roofFront, u), a = v * Math.PI / 2;
      return [side*(roofHalf-.023+.039*Math.sin(a)), roofY(roofHalf)-.042+.042*Math.cos(a), z];
    }, side < 0);
    const upperSideX = y => {
      const t = clamp((y-belt)/(roofTop-belt),0,1);
      return side * (THREE.MathUtils.lerp(half, roofHalf+.005, t) + .006 * Math.sin(t * Math.PI));
    };
    surface(g,m.glossBlack,70,6,(u,v)=>{
      const z=THREE.MathUtils.lerp(-2.329,.560,u),y=1.853+.054*v;
      return [upperSideX(y)+side*(.004+.002*Math.sin(v*Math.PI)),y,z];
    },side>0).name='3x-glazing-header';
    const frontWindow = [[.953,belt+.009],[-.174,belt+.009],[-.188,roofTop-.071],[.530,roofTop-.071]];
    const rearWindow = [[-.227,belt+.014],[-.945,belt+.017],[-1.058,belt+.043],[-1.134,belt+.088],[-1.174,belt+.152],[-1.158,roofTop-.071],[-.235,roofTop-.071]];
    const quarterWindow = [[-1.526,belt+.170],[-2.257,belt+.150],[-2.219,roofTop-.087],[-1.355,roofTop-.083],[-1.415,belt+.251]];
    windowPanel(g, { ...m, glass: m.windscreen }, frontWindow.map(([z,y])=>[upperSideX(y)+side*.003,y,z]), .044, .026, {bow:.004});
    windowPanel(g, { ...m, glass: m.privacyGlass }, rearWindow.map(([z,y])=>[upperSideX(y)+side*.003,y,z]), .045, .046, {bow:.004});
    const quarterOuter=[[-.991,belt+.004],[tail+.076,belt+.004],[-2.328,roofTop-.046],[-1.201,roofTop-.046],[-1.214,belt+.285],[-1.200,belt+.176],[-1.113,belt+.086]];
    const quarterPanel=perforatedFace(g,m.paint,quarterOuter,[roundedOutline(quarterWindow.map(([z,y])=>[z,y,0]),.071).map(([z,y])=>[z,y])],(z,y)=>[upperSideX(y),y,z],.07,side>0);
    // Analytic section normals avoid narrow triangulation bands across this
    // gently curved painted sail panel beside the small quarter window.
    const qp=quarterPanel.geometry.attributes.position,qn=quarterPanel.geometry.attributes.normal;
    for(let i=0;i<qp.count;i++){
      const y=qp.getY(i),h=.0003,slope=(upperSideX(y+h)-upperSideX(y-h))/(2*h),normal=v3(side,-side*slope,0).normalize();
      qn.setXYZ(i,normal.x,normal.y,normal.z);
    }
    const quarterLiner=quarterPanel.geometry.clone(),ql=quarterLiner.attributes.position;
    for(let i=0;i<ql.count;i++)ql.setX(i,ql.getX(i)-side*.014);
    finish(new THREE.Mesh(quarterLiner,m.interior),g);
    windowPanel(g,{...m,glass:m.privacyGlass},quarterWindow.map(([z,y])=>[upperSideX(y)+side*.004,y,z]),.035,.071,{bow:.004});
    const pillar=(a,b,width,material)=>surface(g,material,8,20,(u,v)=>{
      const z=THREE.MathUtils.lerp(a[0],b[0],v)+(u-.5)*width,y=THREE.MathUtils.lerp(a[1],b[1],v);
      return [upperSideX(y)+side*.010*Math.sin(u*Math.PI),y,z];
    },side>0);
    pillar([1.011,belt-.003],[.578,roofTop-.035],.075,m.glossBlack);
    pillar([-.204,belt+.005],[-.212,roofTop-.038],.057,m.glossBlack);
    // A smooth rear-door window sweep meets the broad painted sail pillar.
    // Its upper/lower radii are visibly different from a rectangular C-pillar.
    const rearGlassEdge=[[-.942,belt+.014],[-1.055,belt+.040],[-1.137,belt+.086],[-1.181,belt+.151],[-1.178,roofTop-.037]];
    const rearSealCurve=new THREE.CatmullRomCurve3(rearGlassEdge.map(([z,y])=>v3(z,y,0)),false,'centripetal');
    surface(g,m.glossBlack,3,40,(u,v)=>{
      const p=rearSealCurve.getPoint(v),t=rearSealCurve.getTangent(v),d=(u-.5)*.049*THREE.MathUtils.smoothstep(v,0,.075),z=p.x-t.y*d,y=p.y+t.x*d;
      return [upperSideX(y)+side*.003,y,z];
    },side<0);
    curvedLine(g,m.glossBlack,[[upperSideX(belt+.005),belt+.006,1.018],[upperSideX(belt+.005),belt+.006,-.22],[upperSideX(belt+.016),belt+.016,-.945]],.011);
    // Two shallow door shells share the body's crease and its inset handle cups.
    const seam=(points,r=.0023)=>{
      const curve=panelJoint(points,.026);
      surface(g,m.dark,110,1,(u,v)=>{
        const p=curve.getPointAt(u),t=curve.getTangentAt(u),d=(v-.5)*r*1.5,z=p.x-t.y*d,y=p.y+t.x*d;
        return [side*(sheetX(y,z)+.0018),y,z];
      },side>0);
    };
    seam([[.990,belt-.010],[.998,.86],[.932,.575],[.808,.524],[-.084,.523],[-.189,.587],[-.197,belt-.007]]);
    seam([[-.224,belt-.007],[-.219,.576],[-.303,.524],[-.839,.523],[-.964,.687],[-1.101,.918],[-1.135,1.225],[-1.069,belt+.018]]);
    for(const z of [.008,-.909]){
      const y=1.280,x=side*(sideX(y,z)+.003);
      surface(g,m.dark,48,6,(u,v)=>{
        const a=u*Math.PI*2,zz=z+Math.cos(a)*.099*v,yy=y-.007+Math.sin(a)*.024*v;
        return[side*(sideX(yy,zz)+.0015),yy,zz];
      },side>0);
      surface(g,m.paint,56,16,(u,v)=>{
        const a=u*Math.PI*2,t=v*2-1,cap=Math.sqrt(Math.max(0,1-Math.max(0,(Math.abs(t)-.78)/.22)**2)),zz=z+t*.088;
        return[x+side*(.011+.019*Math.sin(v*Math.PI)+.012*Math.cos(a)*cap),y+.013*Math.sin(a)*cap,zz];
      },side<0).name='hummer-formed-pull-handle-'+side+'-'+z;
      roundedBox(g,m.chrome,x+side*.043,y+.006,z+.008,.004,.005,.118,.002);
    }
    // Angular arch trim has a matching inner reveal, flared outer shoulder and
    // actual open dark wheelhouse. Its outer face defines the published width.
    for(const axle of [frontAxle,rearAxle]){
      const inner=[[-.647,.490],[-.451,.954],[-.347,1.069],[.347,1.069],[.451,.954],[.647,.490]];
      const outerYZ=[[-.732,.466],[-.528,1.022],[-.393,1.142],[.393,1.142],[.528,1.022],[.732,.466]];
      if (axle === frontAxle) {
        // The leading trim terminates in the bumper at its lower corner;
        // continuing the rearward rocker profile here creates a hanging fin.
        inner[5] = [.530, .660]; outerYZ[5] = [.580, .660];
      }
      const roundedArch = points => {
        const pts = points.map(([z, y]) => v3(z, y, 0)), curve = new THREE.CurvePath();
        let start = pts[0];
        for (let i = 1; i < pts.length - 1; i++) {
          const p = pts[i], distance = Math.min(.060, p.distanceTo(pts[i - 1]) * .32, p.distanceTo(pts[i + 1]) * .32);
          const entry = p.clone().add(pts[i - 1].clone().sub(p).normalize().multiplyScalar(distance));
          const exit = p.clone().add(pts[i + 1].clone().sub(p).normalize().multiplyScalar(distance));
          curve.add(new THREE.LineCurve3(start, entry));
          curve.add(new THREE.QuadraticBezierCurve3(entry, p, exit)); start = exit;
        }
        curve.add(new THREE.LineCurve3(start, pts.at(-1))); return curve;
      };
      const innerCurve=roundedArch(inner), outerCurve=roundedArch(outerYZ);
      surface(g,m.black,80,12,(u,v)=>{
        const a=innerCurve.getPoint(u),b=outerCurve.getPoint(u);
        // A flatter molded face with a small rolled outer lip replaces the
        // inflated semicircular highlight of the old arch trim.
        const shoulder=THREE.MathUtils.smoothstep(v,0,.22)*(1-THREE.MathUtils.smoothstep(v,.81,1));
        return [side*(outer-.039+.028*shoulder+.008*Math.sin(v*Math.PI)),THREE.MathUtils.lerp(a.y,b.y,v),axle+THREE.MathUtils.lerp(a.x,b.x,v)];
      },side>0);
      // Each outside lower end flows into its black bumper corner. It is not
      // an isolated painted tab hanging below that bumper.
      const bodyRange = axle === frontAxle ? [0, .79] : [.21, 1];
      for (const [from, to, material] of [[bodyRange[0], bodyRange[1], m.paint],
        axle === frontAxle ? [.79, 1, m.black] : [0, .21, m.black]]) {
        surface(g,material,Math.ceil((to-from)*80),10,(u,v)=>{
          const b=outerCurve.getPoint(THREE.MathUtils.lerp(from,to,u)),z=axle+b.x;
          return [side*THREE.MathUtils.lerp(outer-.010,sideX(b.y,z),v),b.y+.025*Math.sin(v*Math.PI),z];
        },side>0);
      }
      // The 3X turns the rear wheels too. Allow for opposite steering
      // angles and full jounce at the inboard edges of all four tubs.
      const innerX=axle>0?.424:.611;
      surface(g,m.dark,72,8,(u,v)=>{
        const a=innerCurve.getPoint(u);
        return [side*THREE.MathUtils.lerp(innerX,outer-.043,v),a.y-.006,axle+a.x];
      },side>0);
      // A continuous inner liner closes the arch toward the battery/frame.
      // The tire and steering sweep remain outside this shell, so the wheel
      // opening stays dimensional without exposing daylight through the car.
      const liner=profile(g,m.black,[[-.406,.48],[-.637,.49],[-.442,.960],[-.343,1.067],
        [.343,1.067],[.442,.960],[.636,.49],[.406,.48]],.016,.007);
      liner.position.set(side*innerX,0,axle);
      surface(g,m.dark,80,1,(u,v)=>{
        const p=outerCurve.getPoint(u),t=outerCurve.getTangent(u),d=(v-.5)*.0048;
        return [side*(outer-.008),p.y+t.x*d+.0015,axle+p.x-t.y*d];
      },side<0);
    }
    hummerSides(g,m,geometry,side,sheetX,outer,[frontAxle,rearAxle]);
    hummerMirror(g,m,geometry,side);
    // The front turn signals have a narrow visible return on the flank.
    const returnPoint=(u,v,rise=0)=>{
      const y=1.188+.114*v;
      return [side*(.975+.008*(1-u)+rise),y,2.235+.042*u];
    };
    surface(g,m.black,9,12,(u,v)=>returnPoint(u,v,.004),side>0);
    surface(g,m.amber,9,14,(u,v)=>returnPoint(.20+.72*u,.08+.84*v,.005+.001*(.5-.5*Math.cos(6*Math.PI*u))),side>0);
    surface(g,m.lens,10,9,(u,v)=>returnPoint(u,v,.008),side>0);
  }
  // Steep windshield, three independently modeled wipers and central marker trio.
  windowPanel(g,{...m,glass:m.windscreen},[[-.956,1.444,.949],[.956,1.444,.949],[roofHalf-.014,roofTop-.060,.583],[-roofHalf+.014,roofTop-.060,.583]],.034,.046,{bow:.012});
  for(const x of [-.58,0,.58]){
    line(g,m.black,[x-.110,1.462,.968],[x+.085,1.482,.962],.0055);
    line(g,m.black,[x+.085,1.482,.962],[x+.226,1.560,.905],.0040);
    line(g,m.black,[x-.030,1.509,.938],[x+.302,1.596,.879],.0080);
  }
  for(const x of [-.222,0,.222]){
    roundedBox(g,m.black,x,roofTop+.009,.383,.051,.027,.059,.010);
    roundedBox(g,m.amber,x,roofTop+.017,.405,.033,.018,.025,.007);
  }
  // Slanted rear glazing, side-hinged gate, signature red lenses and the full
  // road-matching spare. The spare axis is horizontal along the vehicle, not a
  // wheel facing sideways as on the driving hubs.
  windowPanel(g,{...m,glass:m.privacyGlass},[[.902,1.413,tail-.021],[-.902,1.413,tail-.021],[-.935,roofTop-.065,roofRear-.021],[.935,roofTop-.065,roofRear-.021]],.052,.039,{bow:.009});
  // Rear D-pillars turn continuously from the side quarter into the slanted
  // rear-glass reveal. The old quarter and rear pane ended independently,
  // leaving a real unglazed opening beside each lower/outer glass corner.
  const rearSideWidth=y=>{
    const t=clamp((y-belt)/(roofTop-belt),0,1);
    return THREE.MathUtils.lerp(half,roofHalf+.005,t)+.006*Math.sin(t*Math.PI);
  };
  for(const side of [-1,1]){
    const wrap=(u,v)=>{
      const y=THREE.MathUtils.lerp(1.413,roofTop-.065,v),t=clamp((y-belt-.004)/(roofTop-.046-belt-.004),0,1);
      const glassX=THREE.MathUtils.lerp(.902,.935,v),glassZ=THREE.MathUtils.lerp(tail-.021,roofRear-.021,v),quarterZ=THREE.MathUtils.lerp(tail+.076,-2.328,t),a=u*Math.PI/2;
      return [side*(glassX+(rearSideWidth(y)-glassX)*Math.sin(a)),y,glassZ+(quarterZ-glassZ)*(1-Math.cos(a))];
    };
    surface(g,m.glossBlack,36,38,wrap,side>0).name='hummer-closed-rear-d-pillar';
    // The painted lower corner also joins the gate cap to the quarter. A
    // narrow black inner return meets the lower rear-glass belt molding.
    const lowerWrap=(u,v)=>{
      const y=THREE.MathUtils.lerp(1.365,1.425,v),innerX=THREE.MathUtils.lerp(.874,.902,v),innerZ=THREE.MathUtils.lerp(tail-.039,tail-.021,v),outerZ=tail+.076,a=u*Math.PI/2;
      const outerX=sideX(Math.min(y,1.421),outerZ);
      return [side*(innerX+(outerX-innerX)*Math.sin(a)),y,innerZ+(outerZ-innerZ)*(1-Math.cos(a))];
    };
    for(const [from,to,mat]of [[0,.20,m.glossBlack],[.20,1,m.paint]])surface(g,mat,18,12,(u,v)=>lowerWrap(THREE.MathUtils.lerp(from,to,u),v),side>0).name='hummer-rear-corner-belt-closure';
  }
  surface(g,m.glossBlack,80,8,(u,v)=>{
    const x=(u*2-1)*.905,y=THREE.MathUtils.lerp(1.377,1.416,v),z=THREE.MathUtils.lerp(tail-.039,tail-.021,v);
    return [x,y,z-.002*(1-(x/.905)**2)*Math.sin(v*Math.PI)];
  },true).name='hummer-lower-rear-glass-belt-closure';
  roundedBox(g,m.paint,0,1.081,tail-.010,1.748,.613,.058,.035);
  hummerGate(g,m,geometry,tail,roofRear);
  const spare=view._wheel(true);spare.root.rotation.y=Math.PI/2;spare.root.position.set(0,1.112,tail-.094);g.add(spare.root);
  for(const x of [-.222,0,.222])roundedBox(g,m.red,x,roofTop+.008,roofRear+.155,.026,.012,.032,.004);
  const shark=profile(g,m.black,[[-1.95,roofTop-.008],[-1.949,roofTop+.021],[-1.83,roofTop+.016],[-1.76,roofTop-.006]],.034,.005);
  shark.position.x=.04;

  // Factory-style two-row cabin visible through the actual windows. Reuse
  // shaped seat upholstery, then supply Hummer's broad rectangular displays.
  view._interior({frontZ:.127,rearZ:-1.033,floor:.557,dashY:1.285,dashZ:.945,width:1.86,seatY:.969,roofY:1.899,rearMirrorZ:.529,
    dashboard:false,centerConsole:false,doorCards:false,rearSeatY:1.006,rearBackHeight:.50});
  roundedBox(g,m.headliner,0,1.894,.423,.222,.048,.315,.016);
  roundedBox(g,m.black,0,1.875,.517,.114,.055,.082,.014);
  // Door trim stays inside the newly formed outer skins. The former generic
  // full-length slab could emerge through a realistic shallow door pressing.
  for(const side of [-1,1])for(const [rear,front,armZ]of [[-.176,.899,.127],[-1.072,-.241,-.691]]){
    surface(g,m.interior,48,12,(u,v)=>[side*.976,THREE.MathUtils.lerp(1.225,belt-.009,v),THREE.MathUtils.lerp(rear,front,u)],side>0);
    surface(g,m.interior,48,6,(u,v)=>[side*THREE.MathUtils.lerp(.923,.994,v),belt-.010,THREE.MathUtils.lerp(rear,front,u)],side>0);
    roundedBox(g,m.black,side*.923,.933,(rear+front)/2,.029,.659,front-rear,.015);
    roundedBox(g,m.hummerInteriorAccent,side*.903,1.143,(rear+front)/2,.024,.049,(front-rear)*.87,.010);
    roundedBox(g,m.interior,side*.883,1.023,armZ,.093,.061,.388,.015);
    line(g,m.chrome,[side*.901,1.159,armZ+.073],[side*.901,1.159,armZ+.190],.005);
  }
  // Close the footwell below the dashboard so the battery/drive-unit geometry
  // cannot show through the passenger compartment when looking through glass.
  profile(g,m.interior,[[.909,.550],[.914,1.196],[.866,1.235],[.857,.551]],1.835,.012);
  roundedBox(g,m.interior,0,.555,.563,1.832,.024,.684,.010);
  roundedBox(g,m.black,0,1.267,.912,1.851,.199,.318,.035);
  roundedBox(g,m.hummerInteriorAccent,0,1.235,.739,1.734,.068,.052,.014);
  roundedBox(g,m.black,-.196,1.369,.738,.337,.192,.037,.012);
  roundedBox(g,m.screen,-.196,1.371,.713,.301,.160,.009,.007);
  roundedBox(g,m.black,.488,1.372,.736,.334,.141,.047,.012);
  roundedBox(g,m.screen,.488,1.372,.708,.302,.112,.009,.006);
  instrumentDisplay(g,m.satinMetal,[.488,1.372,.702],[.302,.112],'energy');
  instrumentDisplay(g,m.satinMetal,[-.196,1.371,.707],[.301,.160],'navigation');
  for(const x of [-.789,-.477,.194,.808]){
    roundedBox(g,m.grille,x,1.290,.737,.077,.110,.024,.011);
    for(let i=0;i<4;i++)roundedBox(g,m.black,x-.024+i*.016,1.290,.721,.006,.086,.010,.002);
  }
  roundedBox(g,m.black,0,.888,-.024,.333,.234,.791,.031);
  roundedBox(g,m.hummerInteriorAccent,0,1.011,.220,.301,.018,.328,.010);
  roundedBox(g,m.dark,-.063,1.043,.278,.081,.059,.126,.010);
  cylinder(g,m.grille,.071,1.034,.083,.044,.024,'y',24);
  for(const z of [-.132,-.284])cylinder(g,m.dark,0,1.009,z,.060,.012,'y',24);
  const steering=new THREE.Group();steering.position.set(.488,1.294,.498);steering.rotation.x=-.22;g.add(steering);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.154,.017,10,48),m.black);steering.add(ring);
  roundedBox(steering,m.black,0,0,.006,.148,.096,.043,.020);
  for(const side of [-1,1])line(steering,m.hummerInteriorAccent,[side*.053,-.023,.012],[side*.132,-.016,.012],.018);
  line(steering,m.black,[0,-.038,0],[0,-.138,0],.025);
  view.root.userData.visualModel.hummer = {version:HUMMER_MODEL_VERSION,bodySurfaceRevision:8,physicalBonnetVents:true,rolledArchMoldings:true,closedRearGlazingCorners:true,source:'Original mesh from GMC MY24 brochure and reference photographs',
    wheelbase:wb,bodyWidth:2.1971,bodyLength:4.99872,frontAxleZ:frontAxle,rearAxleZ:rearAxle,
    roofPanels:4,wipers:3,roadMatchingSpare:true,batteryUnderfloor:true,independentAxles:2,
    nose:bumperFront,hoodFront:nose,tail,opaqueRoof:true,trim:'3X Extreme Off-Road Package',airSuspensionUsesPhysicalChassisPose:true};

}

// The game supplies the three drive units, upper pack and moving control
// arms. The stepped shields wrap the stationary body between those parts.
export function buildHummerUnderbody(view, geometry) {
  const {roundedBox,cylinder}=geometry,{body:g,materials:m,spec}=view;
  const y=spec.visualBase?.clearance??spec.clearance;
  floorPressing(g,m.black,'3x-cab-pressing',[
    [-2.411,.804,.699],[-2.188,.818,.654],[-2.061,.609,.614],
    [-1.205,.595,.547],[-1.083,.853,.528],[.995,.842,.512],
    [1.138,.447,.544],[1.213,.426,.612],[1.974,.427,.674],[2.143,.631,.709]
  ],.028,9);
  floorPressing(g,m.dark,'3x-structural-battery-case',[
    [-1.274,.559,y+.126],[-1.121,.666,y+.123],[-1.009,.820,y+.123],
    [.957,.819,y+.123],[1.087,.592,y+.123],[1.169,.408,y+.126]
  ],.231);
  // Independent stamped pans, with lap joints and raised channels.
  const plates=[
    [[-2.063,.535,.412],[-1.839,.560,.346],[-1.441,.562,.335],[-1.181,.562,y+.026]],
    [[-1.183,.575,y+.024],[-1.031,.721,y+.022],[-.958,.811,y+.019],[-.432,.81,y+.019]],
    [[-.429,.81,y+.019],[.419,.81,y+.019]],
    [[.422,.81,y+.019],[.925,.81,y+.019],[1.058,.615,y+.020],[1.162,.406,y+.028]],
    [[1.165,.407,y+.029],[1.386,.406,.338],[1.719,.407,.376],[1.800,.407,.399]]
  ];
  for(const rows of plates)floorPressing(g,m.satinMetal,'3x-pack-protector',rows,.021,9);
  for(const s of [-1,1]){
    roundedBox(g,m.dark,s*.854,y+.137,-.028,.099,.204,2.021,.024);
    roundedBox(g,m.dark,s*.797,y+.029,-.024,.092,.044,1.957,.010);
    for(const z of [-.913,-.677,-.459,-.399,-.15,.158,.39,.45,.671,.889]){
      cylinder(g,m.black,s*.744,y+.014,z,.020,.023,'y',16);
      cylinder(g,m.satinMetal,s*.744,y+.003,z,.012,.010,'y',6);
    }
  }
  view.root.userData.visualModel.drivenAxles={front:true,rear:true};
  view.root.userData.visualModel.underbody='shielded high-voltage pack, three drive units, independent suspension';
}

/** Normalized telescopic air strut; endpoints use the actual body/hub rig. */
export function createHummerAirStrutGeometry(THREE) {
  const profile=[[.029,-.5],[.029,-.45],[.032,-.42],[.033,-.38],[.065,-.35]];
  for(let i=0;i<6;i++){const y=-.34+i*.097;profile.push([.073,y],[.066,y+.032],[.061,y+.060],[.069,y+.083]);}
  profile.push([.062,.273],[.043,.290],[.019,.305],[.019,.444],[.037,.460],[.037,.5]);
  const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),24);
  const p=geometry.attributes.position,colors=new Float32Array(p.count*3),rubber=new THREE.Color('#242a2d'),steel=new THREE.Color('#9aa6aa');
  for(let i=0;i<p.count;i++){const y=p.getY(i);(y>.302&&y<.446?steel:rubber).toArray(colors,i*3);}
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));return geometry;
}
