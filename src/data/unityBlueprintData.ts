export interface UnityScriptSpec {
  filename: string;
  system: string;
  summary: string;
  code: string;
}

export const UNITY_HIERARCHY_TREE = `ShipBridgeSimulator_Quest3.unity
├── XR_Rig_Origin (OVRCameraRig + PlayerLocomotor - LocalFloor, parented to OwnShip_Root)
│   ├── TrackingSpace
│   │   ├── CenterEyeAnchor (MainCamera, Near: 0.12, Far: 15000, MSAA 4x)
│   │   ├── LeftHandAnchor
│   │   │   ├── ControllerInteractor (Poke / Grab / RayInteractor)
│   │   │   └── TeleportInteractor (Meta XR Parabolic Arc Raycaster + TeleportArcVisual)
│   │   └── RightHandAnchor
│   │       ├── ControllerInteractor (Poke / Grab / RayInteractor)
│   │       └── TeleportInteractor (Optional Dominant-Hand Teleport Raycaster)
│   └── TeleportHotspots (TeleportInteractable Snap Anchors)
│       ├── Pad_HelmStation
│       ├── Pad_ECDISWorkstation
│       ├── Pad_RadarConsole
│       ├── Pad_PortBridgeWing
│       ├── Pad_StarboardBridgeWing
│       ├── Pad_CaptainsChair
│       └── Pad_InstructorStation
├── SimulationManagers
│   ├── NavigationManager (Authoritative VesselState + Simulation Clock)
│   ├── WeatherManager (Directional Sun, FogExp2, RainVFX, Wind/Current)
│   ├── OceanEnvironmentManager (URP Gerstner Ocean Plane + Buoyancy)
│   ├── ScenarioManager (Training Modules 1-8 + Waypoints)
│   └── TrainingEvaluationManager (Scoring + PDF/JSON Export)
├── OwnShip_Root (ShipController + ShipPhysicsManager)
│   ├── Hull_And_Foredeck (LOD0/LOD1/LOD2, Cargo Hatches, Cranes, Foremast)
│   ├── Bridge_Superstructure (Baked Lightmaps + Static Occlusion)
│   │   ├── BridgeDeck_WalkableSurfaces (TeleportInteractable Layer: BridgeDeck)
│   │   ├── PortAndStarboardWings (TeleportInteractable Layer: BridgeWings)
│   │   ├── BridgeWindows_Panoramic (URP Thin Glass Shader)
│   │   ├── HelmConsole
│   │   │   ├── SteeringWheel_Interactable (VRSteeringWheel + Grabbable)
│   │   │   ├── EngineTelegraph_Interactable (VREngineTelegraph + Haptics)
│   │   │   ├── RudderAngleIndicator_Dial
│   │   │   ├── CompassDisplay_Repeater (CompassDisplay.cs)
│   │   │   └── SpeedLogDisplay_Panel (SpeedLogDisplay.cs)
│   │   ├── RadarWorkstation (RadarSystem + RenderTexture PPI)
│   │   ├── ECDISWorkstation (ECDISSystem + Chart Overlay)
│   │   ├── InstructorStation_Console (Telemetry Monitor + Fault Panel)
│   │   └── VHF_Radio_Panel (CommunicationManager + CrewAIManager)
│   └── NavLights_Group (Port Red, Starboard Green, Masthead White)
└── MaritimeWorld_Sector
    ├── CoastalLandmarks (Islands, Breakwaters, Rotating Lighthouse)
    ├── Buoyage_Network (Port/Starboard Lateral & Cardinal Buoys)
    └── AITraffic_Container (Independent COLREG Vessels)`;

export const QUEST3_BUILD_CHECKLIST = [
  'Unity 6 LTS (6000.0.x) with Universal Render Pipeline (URP) Forward+ Renderer',
  'Android Build Support (IL2CPP Scripting Backend, Target Architecture: ARM64 only)',
  'XR Plug-in Management -> Android -> Enable OpenXR + Meta Quest Feature Group',
  'Install Meta XR All-in-One SDK (v68+) & Meta XR Interaction SDK via Package Manager',
  'Quest 3 Performance: Foveated Rendering (High), MSAA 4x, Application SpaceWarp (optional), Target 72/90 Hz',
  'Texture Compression: ASTC; Static Bridge Geometry: Baked Lightmaps + Occlusion Culling',
  'Deploy APK via USB-C with Meta Quest Developer Mode enabled: adb install -r MeridianBridgeVR.apk',
];

export const UNITY_CS_SCRIPTS: UnityScriptSpec[] = [
  {
    filename: 'ShipParametersSO.cs',
    system: 'ScriptableObject Config',
    summary: 'Configurable vessel displacement, inertia, max RPM, rudder rate, and thruster authority.',
    code: `using UnityEngine;

namespace MeridianBridgeVR.Simulation
{
    [CreateAssetMenu(fileName = "ShipParameters", menuName = "MeridianBridge/Ship Parameters")]
    public class ShipParametersSO : ScriptableObject
    {
        [Header("Vessel Particulars")]
        public string vesselName = "M/V Meridian Pioneer";
        public float lengthMeters = 180f;
        public float beamMeters = 30f;
        public float draftMeters = 10.2f;
        public float displacementTonnes = 44500f;

        [Header("Propulsion & Speed")]
        public float maxSpeedKnots = 15.0f;
        public float maxRpm = 112f;
        public float rpmSpoolRate = 10.5f;
        public float surgeInertiaSeconds = 38.0f;

        [Header("Steering & Thrusters")]
        public float maxRudderDeg = 35f;
        public float rudderRateDegPerSec = 3.2f;
        public float yawAuthority = 1.0f;
        public float yawDamping = 0.85f;
        public float bowThrusterMaxKnots = 1.8f;
    }
}`,
  },
  {
    filename: 'NavigationManager.cs',
    system: 'Authoritative Vessel State',
    summary: 'Single source of truth for VesselState & simulation clock shared across Compass, Radar, ECDIS, GPS, and AIS.',
    code: `using System;
using UnityEngine;

namespace MeridianBridgeVR.Simulation
{
    [Serializable]
    public struct VesselState
    {
        public double latitude;
        public double longitude;
        public float headingDeg;
        public float cogDeg;
        public float stwKnots;
        public float sogKnots;
        public float rudderAngleDeg;
        public float commandedRudderDeg;
        public float rateOfTurnDegPerMin;
        public float engineRpm;
        public int telegraphOrder; // -4 Full Astern to +4 Full Ahead
        public float bowThrusterPct;
        public float depthUnderKeelMeters;
        public float simTimeSeconds;
    }

    public class NavigationManager : MonoBehaviour
    {
        public static NavigationManager Instance { get; private set; }

        [Header("Reference Origin (WGS-84)")]
        public double originLat = 1.265;
        public double originLon = 103.822;

        public VesselState CurrentState { get; private set; }
        public event Action<VesselState> OnStateUpdated;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        public void PublishState(VesselState state, Vector3 worldPos)
        {
            const double metersPerDegLat = 110574.0;
            double metersPerDegLon = 111320.0 * Math.Cos(originLat * Math.PI / 180.0);

            state.latitude = originLat + (worldPos.z / metersPerDegLat);
            state.longitude = originLon + (worldPos.x / metersPerDegLon);
            CurrentState = state;
            OnStateUpdated?.Invoke(CurrentState);
        }
    }
}`,
  },
  {
    filename: 'ShipPhysicsManager.cs',
    system: 'Hydrodynamics & Environmental Forces',
    summary: 'Computes 3-DOF surge, sway, yaw inertia, rudder flow turning moment, wind leeway, current drift, and wave roll/pitch.',
    code: `using UnityEngine;

namespace MeridianBridgeVR.Simulation
{
    [RequireComponent(typeof(RudderController), typeof(EngineController))]
    public class ShipPhysicsManager : MonoBehaviour
    {
        public ShipParametersSO shipParams;
        public float windSpeedKnots = 10f;
        public float windDirectionDeg = 45f;
        public float currentSpeedKnots = 0.5f;
        public float currentDirectionDeg = 120f;
        public float waveHeightMeters = 1.0f;
        public float waterDepthMeters = 45f;

        private RudderController _rudder;
        private EngineController _engine;

        private float _headingDeg;
        private float _stwKnots;
        private float _swayMps;
        private float _rotDegPerSec;
        private float _bowThrusterPct;
        private float _simTime;

        private const float KnotsToMps = 0.514444f;

        private void Awake()
        {
            _rudder = GetComponent<RudderController>();
            _engine = GetComponent<EngineController>();
            _headingDeg = transform.eulerAngles.y;
        }

        public void SetBowThruster(float pct) => _bowThrusterPct = Mathf.Clamp(pct, -100f, 100f);

        private void FixedUpdate()
        {
            if (shipParams == null) return;
            float dt = Time.fixedDeltaTime;
            _simTime += dt;

            // 1. Shallow Water Squat & Speed Factor
            float ukc = Mathf.Max(0.3f, waterDepthMeters - shipParams.draftMeters);
            float ukcRatio = ukc / shipParams.draftMeters;
            float shallowFactor = ukcRatio < 0.8f ? 0.78f + 0.22f * (ukcRatio / 0.8f) : 1.0f;

            // 2. Surge Hydrodynamics (STW)
            float rpmRatio = _engine.CurrentRpm / shipParams.maxRpm;
            float asternEff = rpmRatio < 0f ? 0.65f : 1.0f;
            float targetStw = rpmRatio * shipParams.maxSpeedKnots * asternEff * shallowFactor;

            float rudderDrag = (Mathf.Abs(_rudder.CurrentRudderDeg) / shipParams.maxRudderDeg) * 0.16f;
            targetStw *= (1f - rudderDrag);

            float tau = Mathf.Abs(targetStw) < Mathf.Abs(_stwKnots)
                ? shipParams.surgeInertiaSeconds * 1.45f
                : shipParams.surgeInertiaSeconds;
            _stwKnots += (targetStw - _stwKnots) * (1f - Mathf.Exp(-dt / tau));

            // 3. Yaw Moment (Water Flow over Rudder + Prop Wash + Bow Thruster)
            float stwMps = _stwKnots * KnotsToMps;
            float propWash = Mathf.Max(0f, rpmRatio) * 3.4f;
            float flowFactor = Mathf.Min(1.25f, (Mathf.Abs(stwMps) + propWash * 0.45f) /
                                                 (shipParams.maxSpeedKnots * KnotsToMps * 0.65f));
            float flowDir = stwMps >= -0.3f ? 1f : -0.7f;
            float rudderTurn = (_rudder.CurrentRudderDeg / shipParams.maxRudderDeg) *
                               flowFactor * flowDir * 1.38f * shipParams.yawAuthority;

            float bowEff = Mathf.Max(0.15f, 1f - Mathf.Abs(_stwKnots) / 7.5f);
            float bowTurn = (_bowThrusterPct / 100f) * 0.95f * bowEff;

            float targetRot = rudderTurn + bowTurn;
            float yawAlpha = 1f - Mathf.Exp(-dt / (3.2f / shipParams.yawDamping));
            _rotDegPerSec += (targetRot - _rotDegPerSec) * yawAlpha;
            _headingDeg = Mathf.Repeat(_headingDeg + _rotDegPerSec * dt, 360f);

            // 4. Current Drift & World Position Integration (Unity +Z = North, +X = East)
            float headRad = _headingDeg * Mathf.Deg2Rad;
            Vector3 fwd = new Vector3(Mathf.Sin(headRad), 0f, Mathf.Cos(headRad));
            Vector3 right = new Vector3(Mathf.Cos(headRad), 0f, -Mathf.Sin(headRad));

            float windRelRad = (windDirectionDeg - _headingDeg) * Mathf.Deg2Rad;
            float targetSway = (-_rotDegPerSec * 0.08f * Mathf.Abs(stwMps))
                             + Mathf.Sin(windRelRad) * (windSpeedKnots * KnotsToMps) * 0.045f;
            _swayMps += (targetSway - _swayMps) * (1f - Mathf.Exp(-dt / 2.8f));

            float curRad = currentDirectionDeg * Mathf.Deg2Rad;
            Vector3 curVel = new Vector3(Mathf.Sin(curRad), 0f, Mathf.Cos(curRad)) * (currentSpeedKnots * KnotsToMps);
            Vector3 worldVel = fwd * stwMps + right * _swayMps + curVel;

            transform.position += worldVel * dt;

            // 5. Wave Roll, Pitch & Heave Attitude
            float rollDeg = Mathf.Sin(_simTime * 0.85f) * 0.7f * waveHeightMeters - (_rotDegPerSec * 0.45f);
            float pitchDeg = Mathf.Sin(_simTime * 1.12f) * 0.4f * waveHeightMeters;
            transform.rotation = Quaternion.Euler(pitchDeg, _headingDeg, rollDeg);

            float sogKnots = worldVel.magnitude / KnotsToMps;
            float cogDeg = sogKnots > 0.15f
                ? Mathf.Repeat(Mathf.Atan2(worldVel.x, worldVel.z) * Mathf.Rad2Deg, 360f)
                : _headingDeg;

            NavigationManager.Instance?.PublishState(new VesselState
            {
                headingDeg = _headingDeg,
                cogDeg = cogDeg,
                stwKnots = _stwKnots,
                sogKnots = sogKnots,
                rudderAngleDeg = _rudder.CurrentRudderDeg,
                commandedRudderDeg = _rudder.CommandedRudderDeg,
                rateOfTurnDegPerMin = _rotDegPerSec * 60f,
                engineRpm = _engine.CurrentRpm,
                telegraphOrder = _engine.TelegraphOrder,
                bowThrusterPct = _bowThrusterPct,
                depthUnderKeelMeters = ukc,
                simTimeSeconds = _simTime
            }, transform.position);
        }
    }
}`,
  },
  {
    filename: 'RudderController.cs',
    system: 'Steering Servo',
    summary: 'Translates helm wheel rotation (-360° to +360°) into hydraulic rudder actuator movement with failure jam support.',
    code: `using UnityEngine;

namespace MeridianBridgeVR.Simulation
{
    public class RudderController : MonoBehaviour
    {
        public ShipParametersSO shipParams;
        public bool steeringFailure;
        public float jammedRudderDeg;

        public float CommandedRudderDeg { get; private set; }
        public float CurrentRudderDeg { get; private set; }

        public void SetWheelAngle(float wheelAngleDeg)
        {
            if (shipParams == null) return;
            float clampedWheel = Mathf.Clamp(wheelAngleDeg, -360f, 360f);
            CommandedRudderDeg = (clampedWheel / 360f) * shipParams.maxRudderDeg;
        }

        private void FixedUpdate()
        {
            if (shipParams == null) return;
            float target = steeringFailure ? jammedRudderDeg : CommandedRudderDeg;
            CurrentRudderDeg = Mathf.MoveTowards(
                CurrentRudderDeg,
                target,
                shipParams.rudderRateDegPerSec * Time.fixedDeltaTime
            );
        }
    }
}`,
  },
  {
    filename: 'EngineController.cs',
    system: 'Propulsion & Telegraph',
    summary: 'Manages 9-step marine engine telegraph (-4 Full Astern to +4 Full Ahead), RPM inertia, and engine blackout state.',
    code: `using UnityEngine;

namespace MeridianBridgeVR.Simulation
{
    public class EngineController : MonoBehaviour
    {
        public ShipParametersSO shipParams;
        public bool engineFailure;

        public int TelegraphOrder { get; private set; }
        public float TargetRpm { get; private set; }
        public float CurrentRpm { get; private set; }

        private static readonly float[] OrderRatios =
        {
            -0.85f, -0.55f, -0.35f, -0.18f, 0f, 0.22f, 0.42f, 0.72f, 1.0f
        };

        public void SetTelegraphOrder(int order)
        {
            TelegraphOrder = Mathf.Clamp(order, -4, 4);
        }

        private void FixedUpdate()
        {
            if (shipParams == null) return;
            float ratio = OrderRatios[TelegraphOrder + 4];
            TargetRpm = engineFailure ? 0f : ratio * shipParams.maxRpm;
            float rate = engineFailure ? shipParams.rpmSpoolRate * 1.4f : shipParams.rpmSpoolRate;
            CurrentRpm = Mathf.MoveTowards(CurrentRpm, TargetRpm, rate * Time.fixedDeltaTime);
        }
    }
}`,
  },
  {
    filename: 'VRSteeringWheel.cs',
    system: 'Meta XR Interaction (Quest 3)',
    summary: 'Grabbable Meta Quest 3 VR steering wheel using controller/hand tracking rotation and haptic detent ticks.',
    code: `using UnityEngine;
using UnityEngine.XR.Interaction.Toolkit;
using MeridianBridgeVR.Simulation;

namespace MeridianBridgeVR.Interaction
{
    [RequireComponent(typeof(UnityEngine.XR.Interaction.Toolkit.Interactables.XRGrabInteractable))]
    public class VRSteeringWheel : MonoBehaviour
    {
        public RudderController rudderController;
        public Transform wheelVisual;
        public AudioSource tickAudio;
        public float maxWheelAngleDeg = 360f;

        private UnityEngine.XR.Interaction.Toolkit.Interactables.XRGrabInteractable _grab;
        private UnityEngine.XR.Interaction.Toolkit.Interactors.IXRSelectInteractor _activeInteractor;
        private float _currentWheelAngle;
        private float _prevHandAngle;
        private float _lastHapticStep;

        private void Awake()
        {
            _grab = GetComponent<UnityEngine.XR.Interaction.Toolkit.Interactables.XRGrabInteractable>();
            _grab.trackPosition = false;
            _grab.trackRotation = false;
            _grab.selectEntered.AddListener(OnGrabStart);
            _grab.selectExited.AddListener(OnGrabEnd);
        }

        private void OnGrabStart(SelectEnterEventArgs args)
        {
            _activeInteractor = args.interactorObject;
            _prevHandAngle = GetLocalHandAngle(_activeInteractor.transform.position);
        }

        private void OnGrabEnd(SelectExitEventArgs args)
        {
            _activeInteractor = null;
        }

        private void Update()
        {
            if (_activeInteractor != null)
            {
                float handAngle = GetLocalHandAngle(_activeInteractor.transform.position);
                float delta = Mathf.DeltaAngle(_prevHandAngle, handAngle);
                _prevHandAngle = handAngle;

                _currentWheelAngle = Mathf.Clamp(_currentWheelAngle - delta, -maxWheelAngleDeg, maxWheelAngleDeg);
                rudderController?.SetWheelAngle(_currentWheelAngle);

                if (Mathf.Abs(_currentWheelAngle - _lastHapticStep) >= 15f)
                {
                    _lastHapticStep = _currentWheelAngle;
                    tickAudio?.Play();
                }
            }

            if (wheelVisual != null)
            {
                wheelVisual.localRotation = Quaternion.Euler(0f, 0f, -_currentWheelAngle);
            }
        }

        private float GetLocalHandAngle(Vector3 worldPos)
        {
            Vector3 local = transform.InverseTransformPoint(worldPos);
            return Mathf.Atan2(local.y, local.x) * Mathf.Rad2Deg;
        }
    }
}`,
  },
  {
    filename: 'CompassAndSpeedDisplays.cs',
    system: 'Bridge Instrument Repeaters',
    summary: 'Synchronizes physical Gyrocompass card & digital Speed Log (SOG/STW/RPM/Rudder) with NavigationManager.',
    code: `using TMPro;
using UnityEngine;
using MeridianBridgeVR.Simulation;

namespace MeridianBridgeVR.Instruments
{
    public class CompassAndSpeedDisplays : MonoBehaviour
    {
        [Header("3D Compass Card")]
        public Transform compassCardTransform;

        [Header("Console TMP Readouts")]
        public TextMeshProUGUI headingText;
        public TextMeshProUGUI sogStwText;
        public TextMeshProUGUI rudderText;
        public TextMeshProUGUI rpmText;

        private void OnEnable()
        {
            if (NavigationManager.Instance != null)
                NavigationManager.Instance.OnStateUpdated += UpdateInstruments;
        }

        private void OnDisable()
        {
            if (NavigationManager.Instance != null)
                NavigationManager.Instance.OnStateUpdated -= UpdateInstruments;
        }

        private void UpdateInstruments(VesselState state)
        {
            if (compassCardTransform != null)
                compassCardTransform.localRotation = Quaternion.Euler(0f, -state.headingDeg, 0f);

            if (headingText != null)
                headingText.text = $"{Mathf.RoundToInt(state.headingDeg):000}°";

            if (sogStwText != null)
                sogStwText.text = $"SOG {state.sogKnots:0.0} kn\\nSTW {state.stwKnots:0.0} kn";

            if (rudderText != null)
            {
                string side = Mathf.Abs(state.rudderAngleDeg) < 0.5f ? "MID"
                    : state.rudderAngleDeg < 0f ? $"PORT {Mathf.Abs(state.rudderAngleDeg):0.0}°"
                    : $"STBD {state.rudderAngleDeg:0.0}°";
                rudderText.text = side;
            }

            if (rpmText != null)
                rpmText.text = $"{Mathf.RoundToInt(state.engineRpm)} RPM";
        }
    }
}`,
  },
  {
    filename: 'VRTeleportationSetup.cs',
    system: 'Meta XR Interaction SDK Locomotion',
    summary: 'Parabolic TeleportInteractor raycaster, hotspot snapping across bridge wings & instructor station, and ship-local locomotion.',
    code: `using System;
using System.Collections.Generic;
using Oculus.Interaction;
using Oculus.Interaction.Locomotion;
using UnityEngine;

namespace MeridianBridgeVR.Locomotion
{
    public enum BridgeStationHotspot
    {
        Helm,
        ECDIS,
        Radar,
        PortBridgeWing,
        StarboardBridgeWing,
        CaptainsChair,
        InstructorStation
    }

    [Serializable]
    public struct TeleportStationBinding
    {
        public BridgeStationHotspot station;
        public TeleportInteractable hotspotInteractable;
        public Transform anchorTransform;
        public Renderer ringRenderer;
    }

    /// <summary>
    /// Integrates Meta XR Interaction SDK TeleportInteractor (parabolic arc raycaster)
    /// with ship-relative bridge decks, port/starboard wings, and instructor stations.
    /// </summary>
    public class VRTeleportationSetup : MonoBehaviour
    {
        [Header("Meta XR Rig & Ship Parent")]
        [SerializeField] private Transform ownShipRoot;
        [SerializeField] private Transform xrRigOrigin;
        [SerializeField] private FirstPersonLocomotor playerLocomotor;

        [Header("Meta XR Interaction SDK Teleport Interactors")]
        [SerializeField] private TeleportInteractor leftTeleportInteractor;
        [SerializeField] private TeleportInteractor rightTeleportInteractor;
        [SerializeField] private BestHoverInteractorGroup leftInteractorGroup;

        [Header("Bridge Wings & Instructor Station Hotspots")]
        [SerializeField] private List<TeleportStationBinding> stationHotspots = new List<TeleportStationBinding>();
        [SerializeField] private TeleportInteractable wheelhouseFloorInteractable;
        [SerializeField] private TeleportInteractable portWingFloorInteractable;
        [SerializeField] private TeleportInteractable starboardWingFloorInteractable;

        [Header("Visual & Haptic Comfort")]
        [SerializeField] private Color activeStationColor = new Color(0.20f, 0.83f, 0.60f, 0.95f);
        [SerializeField] private Color idleHotspotColor = new Color(0.22f, 0.74f, 0.97f, 0.65f);
        [SerializeField] private OVRInput.Controller leftControllerMask = OVRInput.Controller.LTouch;

        public BridgeStationHotspot CurrentStation { get; private set; } = BridgeStationHotspot.Helm;
        public event Action<BridgeStationHotspot> OnStationTeleported;

        private void Awake()
        {
            // Keep XR Rig parented to OwnShip_Root so pitch, roll, and heading stay locked to the vessel
            if (ownShipRoot != null && xrRigOrigin != null && xrRigOrigin.parent != ownShipRoot)
            {
                xrRigOrigin.SetParent(ownShipRoot, worldPositionStays: false);
            }
        }

        private void OnEnable()
        {
            if (playerLocomotor != null)
            {
                playerLocomotor.WhenLocomotionPerformed += HandleLocomotionPerformed;
            }
        }

        private void OnDisable()
        {
            if (playerLocomotor != null)
            {
                playerLocomotor.WhenLocomotionPerformed -= HandleLocomotionPerformed;
            }
        }

        private void Update()
        {
            // Activate parabolic teleport raycaster while holding Left Grip or Thumbstick Forward
            bool wantTeleportArc = OVRInput.Get(OVRInput.Button.PrimaryHandTrigger, leftControllerMask);
            if (leftTeleportInteractor != null)
            {
                leftTeleportInteractor.gameObject.SetActive(wantTeleportArc);
            }
        }

        public void TeleportToStation(BridgeStationHotspot station)
        {
            foreach (var binding in stationHotspots)
            {
                if (binding.station != station || binding.anchorTransform == null) continue;

                LocomotionEvent evt = new LocomotionEvent(
                    GetInstanceID(),
                    binding.anchorTransform.position,
                    binding.anchorTransform.rotation,
                    LocomotionEvent.TranslationType.Absolute,
                    LocomotionEvent.RotationType.Absolute
                );
                playerLocomotor?.HandleLocomotionEvent(evt);
                SetActiveStationHighlight(station);
                TriggerTeleportHaptic();
                break;
            }
        }

        private void HandleLocomotionPerformed(LocomotionEvent evt)
        {
            if (evt.Translation == LocomotionEvent.TranslationType.None) return;

            TriggerTeleportHaptic();

            // Detect whether player landed on a Bridge Wing or Instructor Station hotspot
            Vector3 rigLocalPos = ownShipRoot != null
                ? ownShipRoot.InverseTransformPoint(xrRigOrigin.position)
                : xrRigOrigin.position;

            BridgeStationHotspot closest = CurrentStation;
            float bestDistSq = 0.65f * 0.65f;

            foreach (var binding in stationHotspots)
            {
                if (binding.anchorTransform == null) continue;
                Vector3 anchorLocal = ownShipRoot != null
                    ? ownShipRoot.InverseTransformPoint(binding.anchorTransform.position)
                    : binding.anchorTransform.position;

                float distSq = (rigLocalPos - anchorLocal).sqrMagnitude;
                if (distSq < bestDistSq)
                {
                    bestDistSq = distSq;
                    closest = binding.station;
                }
            }

            SetActiveStationHighlight(closest);
        }

        private void SetActiveStationHighlight(BridgeStationHotspot active)
        {
            CurrentStation = active;
            foreach (var binding in stationHotspots)
            {
                if (binding.ringRenderer == null) continue;
                binding.ringRenderer.material.color =
                    binding.station == active ? activeStationColor : idleHotspotColor;
            }
            OnStationTeleported?.Invoke(active);
        }

        private void TriggerTeleportHaptic()
        {
            OVRInput.SetControllerVibration(0.35f, 0.45f, leftControllerMask);
            Invoke(nameof(StopHaptic), 0.045f);
        }

        private void StopHaptic()
        {
            OVRInput.SetControllerVibration(0f, 0f, leftControllerMask);
        }
    }
}`,
  },
];
