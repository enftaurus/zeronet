import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'

export const ThreeDHeroScene: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return

    const container = containerRef.current
    const width = container.clientWidth
    const height = container.clientHeight || 450

    // ── Scene, Camera & Renderer ─────────────────────────────────────────────
    const scene = new THREE.Scene()
    
    // Add subtle graphite fog for depth
    scene.fog = new THREE.FogExp2(0x030303, 0.08)

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100)
    camera.position.set(0, 5, 20)
    camera.lookAt(0, 0, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    container.appendChild(renderer.domElement)

    // ── Lights ────────────────────────────────────────────────────────────────
    const ambientLight = new THREE.AmbientLight(0x0f172a, 0.5)
    scene.add(ambientLight)

    const mainLight = new THREE.PointLight(0xff4500, 2, 30)
    mainLight.position.set(5, 5, 5)
    scene.add(mainLight)

    const accentLight = new THREE.PointLight(0x2563eb, 1.5, 30)
    accentLight.position.set(-5, -3, 3)
    scene.add(accentLight)

    const fillLight = new THREE.DirectionalLight(0xffffff, 0.2)
    fillLight.position.set(0, 10, 0)
    scene.add(fillLight)

    // ── Materials ─────────────────────────────────────────────────────────────
    // Apple Vision Pro / Nothing style glassmorphic materials
    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.1,
      roughness: 0.1,
      transparent: true,
      opacity: 0.2,
      transmission: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    })

    const wireframeMaterial = new THREE.MeshBasicMaterial({
      color: 0xff4500,
      wireframe: true,
      transparent: true,
      opacity: 0.15,
    })

    const blueWireframe = new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      wireframe: true,
      transparent: true,
      opacity: 0.2,
    })

    // ── Objects ───────────────────────────────────────────────────────────────
    const group = new THREE.Group()
    scene.add(group)

    // Three floating Google Drive nodes (Cubes)
    // 1. Source node
    const srcGroup = new THREE.Group()
    srcGroup.position.set(-5, 0, 0)
    const srcOuter = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), glassMaterial)
    const srcInner = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 2.1), wireframeMaterial)
    srcGroup.add(srcOuter, srcInner)
    group.add(srcGroup)

    // 2. Dest node
    const dstGroup = new THREE.Group()
    dstGroup.position.set(5, 0, 0)
    const dstOuter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), glassMaterial)
    const dstInner = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.3, 2.3), blueWireframe)
    dstGroup.add(dstOuter, dstInner)
    group.add(dstGroup)

    // 3. Central Transfer engine (octahedron)
    const engGroup = new THREE.Group()
    engGroup.position.set(0, 1.5, -2)
    const engOuter = new THREE.Mesh(new THREE.OctahedronGeometry(1.2), glassMaterial)
    const engInner = new THREE.Mesh(new THREE.OctahedronGeometry(1.3), new THREE.MeshBasicMaterial({
      color: 0xff3300,
      wireframe: true,
      transparent: true,
      opacity: 0.3,
    }))
    engGroup.add(engOuter, engInner)
    group.add(engGroup)

    // Orbital connector splines
    const curves: THREE.CatmullRomCurve3[] = []
    
    // Path 1: Src -> Engine -> Dst
    const path1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5, 0, 0),
      new THREE.Vector3(-2, 1, -1),
      new THREE.Vector3(0, 1.5, -2),
      new THREE.Vector3(2, 1, -1),
      new THREE.Vector3(5, 0, 0),
    ])
    curves.push(path1)

    // Path 2: Src -> Bottom dip -> Dst
    const path2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5, 0, 0),
      new THREE.Vector3(0, -2, 1),
      new THREE.Vector3(5, 0, 0),
    ])
    curves.push(path2)

    // Add visual lines for the curves
    curves.forEach((curve, idx) => {
      const points = curve.getPoints(50)
      const geometry = new THREE.BufferGeometry().setFromPoints(points)
      const material = new THREE.LineBasicMaterial({
        color: idx === 0 ? 0xff4500 : 0x2563eb,
        transparent: true,
        opacity: 0.15,
      })
      const line = new THREE.Line(geometry, material)
      group.add(line)
    })

    // ── Particle Data Packet Flow ─────────────────────────────────────────────
    const particleCount = 200
    const particleGeometry = new THREE.BufferGeometry()
    const positions = new Float32Array(particleCount * 3)
    const colors = new Float32Array(particleCount * 3)

    // Instantiate packet particles flowing along the curves
    const particlesData: {
      curveIndex: number
      t: number // parameter along curve (0 to 1)
      speed: number
      size: number
      type: 'image' | 'video' | 'pdf' | 'doc'
    }[] = []

    const types = ['image', 'video', 'pdf', 'doc'] as const
    const typeColors = {
      image: new THREE.Color(0xff3300), // orange
      video: new THREE.Color(0xef4444), // red
      pdf: new THREE.Color(0x2563eb),   // blue
      doc: new THREE.Color(0x06b6d4),   // cyan
    }

    for (let i = 0; i < particleCount; i++) {
      const curveIndex = Math.floor(Math.random() * curves.length)
      const t = Math.random() // random starting point
      const speed = 0.003 + Math.random() * 0.007
      const type = types[Math.floor(Math.random() * types.length)]
      particlesData.push({ curveIndex, t, speed, size: 2 + Math.random() * 4, type })

      // Initial positions
      const pt = curves[curveIndex].getPointAt(t)
      positions[i * 3] = pt.x
      positions[i * 3 + 1] = pt.y
      positions[i * 3 + 2] = pt.z

      // Initial colors
      const color = typeColors[type]
      colors[i * 3] = color.r
      colors[i * 3 + 1] = color.g
      colors[i * 3 + 2] = color.b
    }

    particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    particleGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    // Canvas particle texture
    const createParticleTexture = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 16
      canvas.height = 16
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const grad = ctx.createRadialGradient(8, 8, 0, 8, 8, 8)
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
        grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.5)')
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, 16, 16)
      }
      return new THREE.CanvasTexture(canvas)
    }

    const particleMaterial = new THREE.PointsMaterial({
      size: 0.35,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: createParticleTexture(),
    })

    const particleSystem = new THREE.Points(particleGeometry, particleMaterial)
    group.add(particleSystem)

    // ── Mouse & Interactivity ────────────────────────────────────────────────
    let targetX = 0
    let targetY = 0
    let mouseX = 0
    let mouseY = 0

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect()
      mouseX = ((e.clientX - rect.left) / width) * 2 - 1
      mouseY = -((e.clientY - rect.top) / height) * 2 + 1
    }

    container.addEventListener('mousemove', handleMouseMove)

    // ── Animation Loop ────────────────────────────────────────────────────────
    let animationFrameId: number

    const clock = new THREE.Clock()

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate)

      const time = clock.getElapsedTime()

      // Rotate nodes individually
      srcGroup.rotation.y = time * 0.4
      srcGroup.rotation.x = time * 0.2
      dstGroup.rotation.y = -time * 0.3
      dstGroup.rotation.z = time * 0.1
      engGroup.rotation.x = time * 0.5
      engGroup.rotation.y = time * 0.5

      // Floating nodes micro-movements
      srcGroup.position.y = Math.sin(time * 1.5) * 0.2
      dstGroup.position.y = Math.sin(time * 1.3) * 0.25
      engGroup.position.y = 1.5 + Math.sin(time * 2.0) * 0.15

      // Smooth mouse rotation interaction
      targetX += (mouseX - targetX) * 0.05
      targetY += (mouseY - targetY) * 0.05
      group.rotation.y = targetX * 0.5
      group.rotation.x = -targetY * 0.3

      // Update particle positions along splines
      const posAttr = particleGeometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < particleCount; i++) {
        const data = particlesData[i]
        data.t += data.speed
        if (data.t > 1) {
          data.t = 0
          data.curveIndex = Math.floor(Math.random() * curves.length)
        }

        const pt = curves[data.curveIndex].getPointAt(data.t)
        
        // Add tiny random jitter for packet dispersion
        const jitterX = Math.sin(time * 5 + i) * 0.05
        const jitterY = Math.cos(time * 5 + i) * 0.05
        
        posAttr.setXYZ(i, pt.x + jitterX, pt.y + jitterY, pt.z)
      }
      posAttr.needsUpdate = true

      renderer.render(scene, camera)
    }

    animate()

    // ── Resize handler ────────────────────────────────────────────────────────
    const handleResize = () => {
      const w = container.clientWidth
      const h = container.clientHeight || 450
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', handleResize)

    // ── Cleanup ───────────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(animationFrameId)
      container.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('resize', handleResize)
      container.removeChild(renderer.domElement)
      scene.clear()
    }
  }, [])

  return (
    <div ref={containerRef} className="w-full h-[400px] md:h-[500px] relative">
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#020202] via-transparent to-transparent z-10" />
    </div>
  )
}
