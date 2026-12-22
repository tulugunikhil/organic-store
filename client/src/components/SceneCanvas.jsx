import { Canvas, useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import { useRef } from "react";

const producePositions = [
  [-1.25, 0.45, 0],
  [0.9, 0.7, -0.3],
  [0.15, -0.75, 0.25],
  [1.35, -0.55, -0.6],
];

function FloatingProduce({ position, index, variant }) {
  const group = useRef(null);
  const palette = variant === "auth"
    ? ["#b9e58c", "#e7c879", "#78bd72", "#d9edae"]
    : ["#b4df82", "#f0a94f", "#83c977", "#e6ce83"];

  useFrame(({ clock, pointer }, delta) => {
    if (!group.current) return;
    const time = clock.getElapsedTime();
    group.current.position.y = position[1] + Math.sin(time * 0.8 + index) * 0.12;
    group.current.rotation.y += delta * (index % 2 ? -0.12 : 0.16);
    group.current.rotation.x = pointer.y * 0.12 + Math.sin(time * 0.35 + index) * 0.04;
    group.current.rotation.z = pointer.x * 0.1;
  });

  return (
    <group ref={group} position={position}>
      <mesh castShadow>
        <sphereGeometry args={[0.48, 20, 16]} />
        <meshStandardMaterial color={palette[index]} roughness={0.42} />
      </mesh>
      <mesh position={[0.22, 0.4, 0]} rotation={[0.3, 0.2, -0.7]} scale={[0.4, 0.12, 0.08]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#d2ef9b" roughness={0.55} />
      </mesh>
      {index === 0 && (
        <mesh position={[0, 0, 0.43]} scale={[0.42, 0.42, 0.18]}>
          <sphereGeometry args={[0.42, 16, 12]} />
          <meshStandardMaterial color="#72502e" roughness={0.8} />
        </mesh>
      )}
    </group>
  );
}

function SceneObjects({ variant, progress }) {
  const group = useRef(null);

  useFrame(({ pointer }, delta) => {
    if (!group.current) return;
    group.current.rotation.y += delta * 0.025;
    group.current.rotation.x += (pointer.y * 0.035 - group.current.rotation.x) * 0.025;
    group.current.rotation.z += (pointer.x * 0.035 - group.current.rotation.z) * 0.025;
    const targetScale = 1 + (progress / 100) * 0.08;
    group.current.scale.x += (targetScale - group.current.scale.x) * delta * 2;
    group.current.scale.y += (targetScale - group.current.scale.y) * delta * 2;
    group.current.scale.z += (targetScale - group.current.scale.z) * delta * 2;
  });

  return (
    <group ref={group}>
      {producePositions.map((position, index) => (
        <FloatingProduce
          key={`${variant}-${index}`}
          position={position}
          index={index}
          variant={variant}
        />
      ))}
      <Sparkles
        count={10}
        position={[0, 0, -0.8]}
        scale={[4.5, 3.2, 1]}
        size={2}
        speed={0.2}
        opacity={0.7}
        color="#e5f4c4"
      />
    </group>
  );
}

export default function SceneCanvas({ variant, progress }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 5], fov: 42 }}
      gl={{ alpha: true, antialias: false, powerPreference: "low-power" }}
      aria-hidden="true"
    >
      <ambientLight intensity={1.7} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <SceneObjects variant={variant} progress={progress} />
    </Canvas>
  );
}
