import { Component, Suspense, useEffect, useRef, useState } from "react";
import { assetSession, invalidateAssets } from '../../lib/api';
import useManagedAsset from '../../lib/useManagedAsset';
import { exportSceneSTL } from "../../lib/stl";
import { Box3, Sphere } from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";

import "./ModelViewer.css";

// Fraction of the viewer the model should fill on first load
const FIT_FILL = 0.7;

function Model({ url, onLoaded, fitRef }) {
    const { scene } = useGLTF(url);
    const get = useThree((state) => state.get);
    const size = useThree((state) => state.size);

    useEffect(() => {
        onLoaded(scene);
        return () => {
            onLoaded(null);
            const resources = new Set();
            scene.traverse(object => {
                if (object.geometry) resources.add(object.geometry);
                const materials = Array.isArray(object.material) ? object.material : [object.material];
                materials.filter(Boolean).forEach(material => {
                    resources.add(material);
                    Object.values(material).filter(value => value?.isTexture).forEach(texture => resources.add(texture));
                });
            });
            resources.forEach(resource => resource.dispose());
        };
    }, [scene, onLoaded, url]);

    useEffect(() => {
        const { camera, controls } = get();
        // Bounding sphere of the whole scan — radius-based fitting handles
        // irregular geometry better than fitting each axis separately.
        const box = new Box3().setFromObject(scene);
        const sphere = box.getBoundingSphere(new Sphere());
        if (!Number.isFinite(sphere.radius) || sphere.radius === 0) return;

        // Distance at which the sphere fills FIT_FILL of the view, checking
        // both vertical and horizontal FOV so nothing clips on narrow screens.
        const verticalFov = (camera.fov * Math.PI) / 180;
        const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * (size.width / size.height));
        const smallestFov = Math.min(verticalFov, horizontalFov);
        const distance = sphere.radius / Math.sin(smallestFov / 2) / FIT_FILL;

        // Keep the camera's current direction, just place it at the right distance
        const direction = camera.position.clone().sub(sphere.center).normalize();
        if (direction.lengthSq() === 0) direction.set(0, 0, 1);
        camera.position.copy(sphere.center).addScaledVector(direction, distance);
        camera.near = distance / 100;
        camera.far = distance * 100;
        camera.updateProjectionMatrix();

        if (controls) {
            controls.target.copy(sphere.center);
            controls.minDistance = distance * 0.25;
            controls.maxDistance = distance * 4;
            controls.update();
        }

        // Expose a fit-to-model reset for the viewer toolbar.
        if (fitRef) {
            fitRef.current = () => {
                const { camera: cam, controls: ctrls } = get();
                const dir = cam.position.clone().sub(sphere.center).normalize();
                if (dir.lengthSq() === 0) dir.set(0, 0, 1);
                cam.position.copy(sphere.center).addScaledVector(dir, distance);
                cam.updateProjectionMatrix();
                if (ctrls) {
                    ctrls.target.copy(sphere.center);
                    ctrls.update();
                }
            };
        }
    }, [scene, get, size, url, fitRef]);

    return <primitive object={scene} />;
}

// Catches GLB load/parse failures so a bad model can't break the page
class ModelErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { failed: false };
    }

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (this.state.failed) {
            return (
                <div className="model-viewer model-viewer-message" role="alert">
                    Could not load the 3D model for this project.
                    {this.props.onRetry && (
                        <button type="button" className="btn btn-secondary btn-small"
                            onClick={() => { this.setState({ failed: false }); this.props.onRetry(); }}>
                            Retry
                        </button>
                    )}
                </div>
            );
        }
        return this.props.children;
    }
}

function ModelViewer({ modelUrl }) {
    const asset = useManagedAsset(modelUrl);
    if (!modelUrl) return null;
    if (asset.loading) return <div className="model-viewer model-viewer-message" role="status">Loading 3D model...</div>;
    if (asset.error) return <div className="model-viewer model-viewer-message" role="alert">{asset.error} <button onClick={invalidateAssets}>Retry</button></div>;
    return asset.url ? <LoadedModelViewer key={asset.url} modelUrl={asset.url} sourceUrl={modelUrl} /> : null;
}

function LoadedModelViewer({ modelUrl, sourceUrl }) {
    const [scene, setScene] = useState(null);
    const [exporting, setExporting] = useState(false);
    const [exportError, setExportError] = useState("");
    const [attempt, setAttempt] = useState(0);
    const active = useRef(true);
    const fitRef = useRef(null);
    const containerRef = useRef(null);

    useEffect(() => {
        active.current = true;
        return () => { active.current = false; useGLTF.clear(modelUrl); };
    }, [modelUrl]);

    async function downloadSTL() {
        if (!scene || exporting) return;
        setExporting(true);
        setExportError("");
        const session = assetSession();
        try {
            await new Promise((resolve) => setTimeout(resolve, 30));
            if (!active.current || session !== assetSession()) return;
            const data = exportSceneSTL(scene);
            const url = URL.createObjectURL(new Blob([data], { type: 'model/stl' }));
            const link = document.createElement('a');
            const name = decodeURIComponent(new URL(sourceUrl, window.location.href).pathname.split('/').pop());
            link.href = url;
            link.download = `${name.replace(/\.(glb|gltf)$/i, '') || 'scan'}.stl`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        } catch (err) {
            setExportError(`Could not export STL: ${err.message}`);
        } finally {
            setExporting(false);
        }
    }

    function toggleFullscreen() {
        const el = containerRef.current;
        if (!el) return;
        if (document.fullscreenElement === el) {
            document.exitFullscreen();
        } else {
            el.requestFullscreen?.();
        }
    }

    return (
        <ModelErrorBoundary onRetry={() => setAttempt((n) => n + 1)}>
            <div className="model-toolbar">
                <button type="button" className="btn btn-secondary btn-small" onClick={downloadSTL} disabled={!scene || exporting}>
                    {exporting ? 'Exporting STL...' : 'Export for CAD (STL)'}
                </button>
                <button type="button" className="btn btn-secondary btn-small" onClick={() => fitRef.current?.()} disabled={!scene}
                    aria-label="Reset camera to fit the model">
                    Reset view
                </button>
                <button type="button" className="btn btn-secondary btn-small" onClick={toggleFullscreen}
                    aria-label="Expand the model viewer">
                    Expand
                </button>
            </div>
            <p className="model-hint">Drag to rotate, right-drag to pan, scroll to zoom. CAD-compatible triangle mesh, not a parametric CAD model.</p>
            {exportError && <p className="form-error" role="alert">{exportError}</p>}
            <div className="model-viewer" ref={containerRef}>
                <Canvas key={attempt} camera={{ position: [0, 0, 4], fov: 45 }}>
                    <ambientLight intensity={0.6} />
                    <directionalLight position={[4, 6, 4]} intensity={1.2} />
                    <Suspense fallback={null}>
                        <Model url={modelUrl} onLoaded={setScene} fitRef={fitRef} />
                    </Suspense>
                    <OrbitControls enablePan makeDefault />
                </Canvas>
            </div>
        </ModelErrorBoundary>
    );
}

export default ModelViewer;
