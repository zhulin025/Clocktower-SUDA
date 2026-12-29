import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {actor,driver} from '../public/models.js';
import {trace} from '../shared/ballistics.js';

test('headshot volumes follow rendered helmet, goggles and vest in different poses',()=>{
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
  try{
    const unit=actor(2),world={ray:(x,y,z,dx,dy,dz,len)=>len};
    const eye=new Vector3(0,1.61,0);
    for(const flags of [{},{crouch:true},{moving:true,run:true},{down:4,crouch:true},{vehicle:1,rider:true},{vehicle:2,rider:false}]){
      const p={x:0,y:0,z:-27,pitch:0,yaw:Math.PI/2,gun:0,...flags};
      let body;
      if(p.vehicle){
        const seat=driver(2,!p.rider);
        // Place the driver's local seat offset in the vehicle's world frame.
        seat.position.applyAxisAngle(new Vector3(0,1,0),-p.yaw).add(new Vector3(p.x,.016,p.z));
        seat.rotation.y=-p.yaw;seat.updateMatrixWorld(true);
        body=seat.children[0];
      }else{
        unit.update(p,1.52);unit.root.updateMatrixWorld(true);body=unit.pose;
      }
      // Local centres in makeSoldier(). Test the side profile, where the
      // uncorrected eye axis would completely miss a running helmet.
      for(const [y,z,head] of [[1.712,.012,true],[1.613,-.127,true],[1.249,-.008,false]]){
        const dir=new Vector3(0,y,z).applyMatrix4(body.matrixWorld).sub(eye).normalize();
        const hit=trace(world,eye,dir,210,[p]);
        assert.equal(hit.victim,p);
        assert.equal(hit.head,head,JSON.stringify({flags,y,z}));
      }
    }
  }finally{delete globalThis.document}
});
