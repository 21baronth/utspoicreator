// Saved roads use chunk indices, not the PLACE_nn numbers in the PAK.
const poiSaveRoute = (() => {
  const stock = row => Number(row.place.slice(-2)) <= 22;
  const meters = n => n == null ? "No route" : n.toLocaleString() + " m";
  const coords = p => "X " + meters(Math.round(p.x)) + " · Y " + meters(Math.round(p.y));
  const free = (row, queue) => stock(row) && !queue.has(row.slot);
  const nearest = (rows, queue) => rows.find(r => r.distance != null && free(r,queue));

  function destination(rows, queue, place) {
    return rows.find(r => queue.get(r.slot) === place)
      ?? rows.find(r => r.place === place && !queue.has(r.slot))
      ?? nearest(rows,queue) ?? rows.find(r => !queue.has(r.slot)) ?? rows[0];
  }

  function assign(queue, slot, place) {
    const next = new Map(queue);
    for (const [id, value] of next) if (value === place) next.delete(id);
    next.set(slot, place);
    return next;
  }

  // Mirror rewrite_save's swaps for the preflight. The prepared review uses the actual save bytes.
  function preview(rows, queue, available) {
    const result = new Map(rows.map(r => [r.slot, r.place]));
    const duplicate = new Set(result.values()).size !== rows.length;
    for (const [id, place] of queue) {
      for (const [old, name] of result) if (place === name) {
        result.set(old, result.get(id));
        break;
      }
      result.set(id,place);
    }
    const missing = [...result.values()].filter(place => !stock({place}) && !available.has(place));
    return {duplicate, missing, result};
  }

  function matches(row, filter, search, queue, title) {
    const group = {all:true, connected:row.distance != null, walk:!!row.anchor?.onFoot,
      free:free(row,queue), custom:!stock(row), queued:queue.has(row.slot)};
    const next = queue.get(row.slot);
    const text = [row.road, row.slot, row.place, title(row.place), next, next && title(next)].join(" ").toLowerCase();
    return group[filter] && text.includes(search.trim().toLowerCase());
  }

  function draw(canvas, rows, selected, player, overview, queue, walking=false) {
    const ctx = canvas.getContext("2d"), w = canvas.width/2, h = canvas.height/2;
    const {anchor} = selected;
    const route = walking ? [] : selected.route;
    if (walking) player=anchor.onFoot;
    const points = [...route, selected, anchor, player, ...(overview ? rows : [])].filter(Boolean);
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const scale = Math.min((w-92)/Math.max(120,x1-x0),(h-54)/Math.max(120,y1-y0));
    const xy = p => [w/2+(p.x-(x0+x1)/2)*scale,h/2+(p.y-(y0+y1)/2)*scale];
    ctx.setTransform(2,0,0,2,0,0);
    ctx.fillStyle="#102338"; ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="#1c3850"; ctx.lineWidth=1;
    ctx.beginPath();
    for (let i=0;i<w;i+=22) { ctx.moveTo(i,0); ctx.lineTo(i,h); }
    for (let i=0;i<h;i+=22) { ctx.moveTo(0,i); ctx.lineTo(w,i); }
    ctx.stroke();
    ctx.lineJoin="round"; ctx.lineCap="round";
    ctx.font="600 11px system-ui"; ctx.textAlign="center";
    const mint="#75edcf", gold="#ffca72", white="#def2ff";
    function line(path,color,width,dash=[]) {
      ctx.beginPath();
      path.forEach((p,i) => i ? ctx.lineTo(...xy(p)) : ctx.moveTo(...xy(p)));
      ctx.strokeStyle=color; ctx.lineWidth=width; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
    }
    function dot(p,r,color) {
      ctx.beginPath(); ctx.arc(...xy(p),r,0,2*Math.PI); ctx.fillStyle=color; ctx.fill();
      ctx.lineWidth=1.5; ctx.strokeStyle="#102338"; ctx.stroke();
    }
    function label(p,text,offset,color) {
      const [x,y]=xy(p);
      ctx.lineWidth=3;ctx.strokeStyle="#102338";ctx.strokeText(text,x,y+offset);
      ctx.fillStyle=color;ctx.fillText(text,x,y+offset);
    }
    if (player && route.length) line([player,route[0]],mint,2,[4,4]);
    line(route,gold,3);
    route.forEach((p,i) => {
      dot(p,3,gold);
      if (!overview && i>0 && i<route.length-1 && scale*756>34 && p.instruction.startsWith("Turn"))
        label(p,i+1,-9,white);
    });
    if (anchor) line([walking?player:selected,anchor],white,2,[3,4]);
    if (overview) for (const r of rows) if (r!==selected) {
      const color=queue.has(r.slot) ? "#dbb1ff" : stock(r) ? "#afcee3" : mint;
      dot(r,5,color); label(r,"#"+r.slot,-9,color);
    }
    if (player) { dot(player,6,mint); label(player,walking?"START":"SAVE",-11,mint); }
    dot(selected,6,gold);
    if (anchor) {
      const [x,y]=xy(anchor);
      ctx.fillStyle=white; ctx.fillRect(x-3,y-3,6,6);
    }
    label(anchor??selected,(anchor?"POI ":"ROAD ")+"#"+selected.slot,walking && player.y>anchor.y?-12:19,gold);
    const unit = [2000,1000,500,200,100,50,20,10].find(n => n*scale<=72);
    if (unit) {
      ctx.fillStyle=white;ctx.textAlign="left";ctx.fillRect(10,h-10,unit*scale,2);
      ctx.fillText(meters(unit),10,h-15);
    }
    return (x,y) => {
      let closest, distance=12;
      for (const r of rows) {
        const [cx,cy]=xy(r), d=Math.hypot(x-cx,y-cy);
        if (d<distance) { closest=r; distance=d; }
      }
      return closest;
    };
  }
  return {stock,meters,coords,nearest,destination,assign,preview,matches,draw};
})();
