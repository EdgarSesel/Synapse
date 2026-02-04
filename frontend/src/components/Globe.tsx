import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sphere, Stars, Html } from '@react-three/drei';
import * as THREE from 'three';

export default function Globe({ status, peers }: { status: string, peers: string[] }) {
  const meshRef = useRef<THREE.Mesh>(null);

  // Generate random positions for peers on the globe
  const peerMarkers = useMemo(() => {
    return peers.map((id) => ({
        id,
        pos: new THREE.Vector3().setFromSphericalCoords(
            1.05, 
            Math.random() * Math.PI, 
            Math.random() * 2 * Math.PI
        )
    }));
  }, [peers]);

  useFrame(() => {
    if (meshRef.current) meshRef.current.rotation.y += 0.001;
  });

  return (
    <>
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
      <ambientLight intensity={0.5} />
      
      <mesh ref={meshRef}>
        <Sphere args={[1, 64, 64]}>
          <meshPhongMaterial color="#051005" emissive="#112211" wireframe opacity={0.3} transparent />
        </Sphere>

        {peerMarkers.map((peer) => (
          <group key={peer.id} position={peer.pos}>
            <Sphere args={[0.015, 16, 16]}>
              <meshBasicMaterial color={status === 'ONLINE' ? "#4ade80" : "#555"} />
            </Sphere>
            <Html distanceFactor={10}>
                <div className="bg-black/60 text-[8px] p-1 border border-green-900 rounded opacity-50">
                    NODE_{peer.id.substring(0,4)}
                </div>
            </Html>
          </group>
        ))}
      </mesh>
    </>
  );
}