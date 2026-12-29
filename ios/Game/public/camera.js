// Bound the entire near rectangle, including the outer corners of a wide
// phone display. The collision margin fits within crouched head clearance.
// Keeping near = 58 mm where possible preserves long-distance depth precision.
export const EYE_GUARD=.139;
export function cameraNear(fov,aspect,radius=EYE_GUARD){
  const slope=Math.tan(fov*Math.PI/360);
  return Math.min(.058,(radius-.01)/Math.sqrt(1+slope*slope*(1+aspect*aspect)));
}

// Interpolation (or a third-person chase arm) must never put a camera on
// the far side of a wall. Sweep from the simulation pose to the proposed
// render pose, including any vertical smoothing, bob or vehicle lift.
export function clipCamera(world,x,y,z,position,radius=EYE_GUARD){
  const dx=position.x-x,dy=position.y-y,dz=position.z-z;
  const length=Math.sqrt(dx*dx+dy*dy+dz*dz);
  if(length<1e-5)return false;
  const hit=world.ray(x,y,z,dx/length,dy/length,dz/length,length,null,radius);
  if(hit>=length)return false;
  const safe=Math.max(0,hit-.006)/length;
  position.x=x+dx*safe;position.y=y+dy*safe;position.z=z+dz*safe;
  return true;
}
