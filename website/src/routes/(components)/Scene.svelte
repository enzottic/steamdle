<script lang="ts">
    import { Canvas, T, useLoader, useTask } from '@threlte/core';
    import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
    import { OrbitControls } from '@threlte/extras'

    const gltf = useLoader(GLTFLoader).load('/steamhappy3d.gltf');

    let rotation = $state(0)
    useTask((delta) => {
      rotation += delta*2
    })
</script>

<T.PerspectiveCamera makeDefault position={[0, 0, 10]} fov={35}>
    <OrbitControls />
</T.PerspectiveCamera>

<T.HemisphereLight args={["#fff4d6", "#2a3a55", 0.9]} />

<T.DirectionalLight position={[4, 6, 8]} intensity={2.2} color="#fff1d0" />
<T.DirectionalLight position={[-6, 1, 4]} intensity={0.6} color="#9fc8ff" />
<T.DirectionalLight position={[0, 4, -8]} intensity={1.8} color="#ffffff" />

{#if $gltf}
    <T
        rotation.y={rotation}
        is={$gltf.scene}
    />
{/if}
