import type { ExerciseDemoVideoInfo, FingerExerciseType } from '../types/rehab';

export interface ExerciseGuideStep {
  stepNumber: number;
  stepTitle: string;
  simpleInstructionEn: string;
  tamilExplanation: string;
  correctHandMovement: string;
  stepPrecaution: string;
}

export interface ExerciseVisualGuide {
  exerciseType: FingerExerciseType;
  exerciseName: string;
  exercisePurpose: string;
  requiredStartingPosition: string;
  repetitionRule: string;
  defaultVideoUrl: string;
  defaultVideoMimeType: string;
  videoDemonstratesSummary: string;
  safetyPrecautions: string[];
  educationalDisclaimer: string;
  steps: ExerciseGuideStep[];
}

export const DEFAULT_EXERCISE_DEMO_VIDEOS: Record<FingerExerciseType, ExerciseDemoVideoInfo> = {
  finger_open_close: {
    exerciseType: 'finger_open_close',
    available: true,
    url: '/videos/exercise-guide/finger_open_close.mp4',
    mimeType: 'video/mp4',
    fileName: 'finger_open_close.mp4',
    isCustomUpload: false,
  },
  finger_spread_close: {
    exerciseType: 'finger_spread_close',
    available: true,
    url: '/videos/exercise-guide/finger_spread_close.mp4',
    mimeType: 'video/mp4',
    fileName: 'finger_spread_close.mp4',
    isCustomUpload: false,
  },
  thumb_fingertip_touch: {
    exerciseType: 'thumb_fingertip_touch',
    available: true,
    url: '/videos/exercise-guide/thumb_fingertip_touch.mp4',
    mimeType: 'video/mp4',
    fileName: 'thumb_fingertip_touch.mp4',
    isCustomUpload: false,
  },
  individual_finger_bend: {
    exerciseType: 'individual_finger_bend',
    available: true,
    url: '/videos/exercise-guide/individual_finger_bend.mp4',
    mimeType: 'video/mp4',
    fileName: 'individual_finger_bend.mp4',
    isCustomUpload: false,
  },
};

export const COMMON_SAFETY_PRECAUTIONS: string[] = [
  'Move slowly and stay within a comfortable, pain-free range.',
  'Do not force your fingers into stiff or uncomfortable positions.',
  'Never increase repetitions beyond your doctor-approved exercise plan.',
  'If pain, swelling, or sharp discomfort increases, stop the exercise immediately.',
];

export const EDUCATIONAL_GUIDE_DISCLAIMER =
  'This visual exercise guide is educational only and does not replace your physiotherapist or doctor instructions.';

export const EXERCISE_VISUAL_GUIDES: Record<FingerExerciseType, ExerciseVisualGuide> = {
  finger_open_close: {
    exerciseType: 'finger_open_close',
    exerciseName: 'Finger Open and Close',
    exercisePurpose:
      'Gently restores full finger flexion and extension mobility while reducing post-surgery or post-injury joint stiffness.',
    requiredStartingPosition:
      'Sit comfortably and hold your hand upright facing the camera with your palm relaxed and fingers naturally extended.',
    repetitionRule: 'One complete open-and-close cycle counts as 1 repetition.',
    defaultVideoUrl: '/videos/exercise-guide/finger_open_close.mp4',
    defaultVideoMimeType: 'video/mp4',
    videoDemonstratesSummary:
      'Demonstrates starting open hand position, curling fingers into a gentle fist, returning to the open start pose, and 1 complete repetition.',
    safetyPrecautions: COMMON_SAFETY_PRECAUTIONS,
    educationalDisclaimer: EDUCATIONAL_GUIDE_DISCLAIMER,
    steps: [
      {
        stepNumber: 1,
        stepTitle: 'Step 1 – Starting Position',
        simpleInstructionEn:
          'Hold your hand comfortably in front of the camera with your palm facing forward and fingers naturally extended.',
        tamilExplanation:
          'Ungal kaiyai camera munbu vasathiyaga pidithu, viralgalai iyalbaaga neetti vaikkavum. (உங்கள் கையை கேமரா முன்பு வசதியாகப் பிடித்து, விரல்களை இயல்பாக நீட்டி வைக்கவும்.)',
        correctHandMovement:
          'Keep your wrist steady and centered in the camera view with all five fingers visible.',
        stepPrecaution: 'Relax your shoulder and forearm; do not lock your wrist.',
      },
      {
        stepNumber: 2,
        stepTitle: 'Step 2 – Open Fingers',
        simpleInstructionEn: 'Gently extend all fingers until they are comfortably straight.',
        tamilExplanation:
          'Ungal ella viralgalaiyum methuvaaga vasathiyana alavukku neraaga neettavum. (உங்கள் எல்லா விரல்களையும் மெதுவாக வசதியான அளவுக்கு நேராக நீட்டவும்.)',
        correctHandMovement:
          'Straighten your thumb, index, middle, ring, and little fingers smoothly without straining.',
        stepPrecaution: 'Stop straightening if you feel pulling or sharp joint pain.',
      },
      {
        stepNumber: 3,
        stepTitle: 'Step 3 – Close Fingers',
        simpleInstructionEn:
          'Slowly bend your fingers toward your palm to form a soft, comfortable fist.',
        tamilExplanation:
          'Ungal viralgalai methuvaaga ullangkaiyai nokki madakki ilaguvaana kai mutti seiyavum. (உங்கள் விரல்களை மெதுவாக உள்ளங்கையை நோக்கி மடக்கி இலகுவான கை முட்டி செய்யவும்.)',
        correctHandMovement:
          'Curl all four fingers evenly into the palm and let the thumb rest gently across the outside.',
        stepPrecaution: 'Do not squeeze tightly or force your fingers closed.',
      },
      {
        stepNumber: 4,
        stepTitle: 'Step 4 – Return',
        simpleInstructionEn:
          'Slowly open your fingers and return to the starting position. One complete open-and-close cycle counts as 1 repetition.',
        tamilExplanation:
          'Methuvaaga viralgalai thirandhu aaramba nilaiku thirumbavum. Oru muzhu thirandhu-moodum sutru 1 ennikkai aagum. (மெதுவாக விரல்களைத் திறந்து ஆரம்ப நிலைக்குத் திரும்பவும். ஒரு முழு திறந்து-மூடும் சுற்று 1 எண்ணிக்கை ஆகும்.)',
        correctHandMovement:
          'Uncurl smoothly until all fingers return upright in front of the camera.',
        stepPrecaution: 'Pause briefly before starting the next repetition and stop if pain increases.',
      },
    ],
  },

  finger_spread_close: {
    exerciseType: 'finger_spread_close',
    exerciseName: 'Finger Spreading and Closing',
    exercisePurpose:
      'Strengthens small hand muscles between the fingers and improves sideways finger control and flexibility.',
    requiredStartingPosition:
      'Hold your open hand upright facing the camera with all four fingers neatly side by side together.',
    repetitionRule: 'One complete spreading-and-closing cycle counts as 1 repetition.',
    defaultVideoUrl: '/videos/exercise-guide/finger_spread_close.mp4',
    defaultVideoMimeType: 'video/mp4',
    videoDemonstratesSummary:
      'Demonstrates starting with fingers together, spreading fingers outward, brief hold, returning smoothly together, and 1 complete repetition.',
    safetyPrecautions: COMMON_SAFETY_PRECAUTIONS,
    educationalDisclaimer: EDUCATIONAL_GUIDE_DISCLAIMER,
    steps: [
      {
        stepNumber: 1,
        stepTitle: 'Step 1 – Starting Position',
        simpleInstructionEn:
          'Hold your hand facing the camera with your fingers straight and resting comfortably together.',
        tamilExplanation:
          'Ungal kaiyai camera-vai paarthu, viralgalai ondraga serthu neraaga vaikkavum. (உங்கள் கையை கேமராவைப் பார்த்து, விரல்களை ஒன்றாகச் சேர்த்து நேராக வைக்கவும்.)',
        correctHandMovement:
          'Keep your palm open and bring your index, middle, ring, and little fingers neatly side by side.',
        stepPrecaution: 'Keep your wrist straight and fingers relaxed, not stiff.',
      },
      {
        stepNumber: 2,
        stepTitle: 'Step 2 – Spread Fingers',
        simpleInstructionEn: 'Slowly spread your fingers apart from each other.',
        tamilExplanation:
          'Ungal viralgalai methuvaaga ovvondraga pirithu virikkavum. (உங்கள் விரல்களை மெதுவாக ஒவ்வொன்றாகப் பிரித்து விரிக்கவும்.)',
        correctHandMovement:
          'Fan all fingers and thumb outward evenly in the same flat plane facing the camera.',
        stepPrecaution: 'Spread only as far as feels comfortable without forcing the web spaces.',
      },
      {
        stepNumber: 3,
        stepTitle: 'Step 3 – Hold',
        simpleInstructionEn:
          'Hold your fingers comfortably spread apart for 1 to 2 seconds without forcing them.',
        tamilExplanation:
          'Viralgalai valikkaththa alavukku viritha nilaiyil 1 mudhal 2 vinaadi neram pidikkavum. (விரல்களை வலிக்காத அளவுக்கு விரித்த நிலையில் 1 முதல் 2 விநாடி நேரம் பிடிக்கவும்.)',
        correctHandMovement:
          'Keep the fingers steady and open while facing the camera so tracking remains clear.',
        stepPrecaution: 'Do not stretch to the point of tremor, cramping, or pain.',
      },
      {
        stepNumber: 4,
        stepTitle: 'Step 4 – Close Fingers',
        simpleInstructionEn:
          'Slowly bring all fingers back together. One complete spreading-and-closing cycle counts as 1 repetition.',
        tamilExplanation:
          'Methuvaaga ella viralgalaiyum meendum ondraga serkkavum. Oru muzhu virithu-serkkum sutru 1 ennikkai aagum. (மெதுவாக எல்லா விரல்களையும் மீண்டும் ஒன்றாகச் சேர்க்கவும். ஒரு முழு விரித்து-சேர்க்கும் சுற்று 1 எண்ணிக்கை ஆகும்.)',
        correctHandMovement:
          'Guide the fingers smoothly inward until they touch lightly side by side again.',
        stepPrecaution: 'Avoid snapping fingers together quickly; keep the return motion controlled.',
      },
    ],
  },

  thumb_fingertip_touch: {
    exerciseType: 'thumb_fingertip_touch',
    exerciseName: 'Thumb-to-Fingertip Touch',
    exercisePurpose:
      'Improves fine thumb opposition, pinch coordination, and fingertip dexterity needed for daily tasks.',
    requiredStartingPosition:
      'Hold your hand comfortably open facing the camera with your thumb and all four fingers clearly visible.',
    repetitionRule: 'Touching all four fingertips once (Index, Middle, Ring, Little) completes 1 round.',
    defaultVideoUrl: '/videos/exercise-guide/thumb_fingertip_touch.mp4',
    defaultVideoMimeType: 'video/mp4',
    videoDemonstratesSummary:
      'Demonstrates open hand start, touching thumb to index, middle, ring, and little fingertips sequentially, returning to start, and 1 complete round.',
    safetyPrecautions: COMMON_SAFETY_PRECAUTIONS,
    educationalDisclaimer: EDUCATIONAL_GUIDE_DISCLAIMER,
    steps: [
      {
        stepNumber: 1,
        stepTitle: 'Step 1 – Starting Position',
        simpleInstructionEn:
          'Hold your hand open in front of the camera with your thumb and all four fingers clearly visible.',
        tamilExplanation:
          'Kattaiviral matrum naangu viralgalum camera-vil thelivaga theriyumpadi kaiyai thirandhu vaikkavum. (கட்டைவிரல் மற்றும் நான்கு விரல்களும் கேமராவில் தெளிவாகத் தெரியும்படி கையைத் திறந்து வைக்கவும்.)',
        correctHandMovement:
          'Keep your fingers gently separated so each fingertip is easy for the thumb to reach.',
        stepPrecaution: 'Relax your palm and keep your hand steady.',
      },
      {
        stepNumber: 2,
        stepTitle: 'Step 2 – Index Finger',
        simpleInstructionEn:
          'Slowly bring your thumb tip to touch the tip of your index finger, forming a gentle circle.',
        tamilExplanation:
          'Ungal kattaiviral nuniyai aalkaatti viral nuniyudan methuvaaga thodavum. (உங்கள் கட்டைவிரல் நுனியை ஆள்காட்டி விரல் நுனியுடன் மெதுவாகத் தொடவும்.)',
        correctHandMovement:
          'Touch tip-to-tip lightly while keeping your other three fingers relaxed and upright.',
        stepPrecaution: 'Do not press hard; a light fingertip touch is enough.',
      },
      {
        stepNumber: 3,
        stepTitle: 'Step 3 – Middle Finger',
        simpleInstructionEn:
          'Release gently, then bring your thumb tip to touch the tip of your middle finger.',
        tamilExplanation:
          'Pinbu kattaiviral nuniyai naduviral nuniyudan methuvaaga thodavum. (பின்பு கட்டைவிரல் நுனியை நடுவிரல் நுனியுடன் மெதுவாகத் தொடவும்.)',
        correctHandMovement:
          'Move the thumb smoothly across to meet the middle fingertip cleanly.',
        stepPrecaution: 'Move slowly; do not rush between fingers.',
      },
      {
        stepNumber: 4,
        stepTitle: 'Step 4 – Ring Finger',
        simpleInstructionEn:
          'Slowly guide your thumb tip to touch the tip of your ring finger.',
        tamilExplanation:
          'Aduthathaga kattaiviral nuniyai modhira viral nuniyudan methuvaaga thodavum. (அடுத்ததாக கட்டைவிரல் நுனியை மோதிர விரல் நுனியுடன் மெதுவாகத் தொடவும்.)',
        correctHandMovement:
          'Keep the wrist relaxed as the thumb reaches across to meet the ring fingertip.',
        stepPrecaution: 'Stop without forcing if reaching the ring finger causes pain.',
      },
      {
        stepNumber: 5,
        stepTitle: 'Step 5 – Little Finger',
        simpleInstructionEn:
          'Slowly touch your thumb tip to the tip of your little (pinky) finger.',
        tamilExplanation:
          'Kadaisiyaga kattaiviral nuniyai sundu viral nuniyudan methuvaaga thodavum. (கடைசியாக கட்டைவிரல் நுனியை சுண்டு விரல் நுனியுடன் மெதுவாகத் தொடவும்.)',
        correctHandMovement:
          'Complete the fourth touch gently before opening the thumb back out.',
        stepPrecaution: 'Only reach as far as comfortable; do not force the little finger.',
      },
      {
        stepNumber: 6,
        stepTitle: 'Step 6 – Return',
        simpleInstructionEn:
          'Slowly return your thumb to the starting open position. Touching all four fingertips once completes 1 round.',
        tamilExplanation:
          'Kattaiviralai methuvaaga aaramba nilaiku thiruppavum. Naangu viralgalaiyum oru murai thoduvathu 1 sutru aagum. (கட்டைவிரலை மெதுவாக ஆரம்ப நிலைக்குத் திருப்பவும். நான்கு விரல்களையும் ஒரு முறை தொடுவது 1 சுற்று ஆகும்.)',
        correctHandMovement:
          'Open the thumb comfortably outward so all five fingers are visible again.',
        stepPrecaution: 'Follow only the number of rounds prescribed by your doctor.',
      },
    ],
  },

  individual_finger_bend: {
    exerciseType: 'individual_finger_bend',
    exerciseName: 'Individual Finger Bending and Straightening',
    exercisePurpose:
      'Isolates and improves tendon gliding and joint range of motion in a single targeted finger.',
    requiredStartingPosition:
      'Hold your hand comfortably open facing the camera with all fingers naturally extended.',
    repetitionRule:
      'One complete bend-and-straighten cycle of the selected finger counts as 1 repetition.',
    defaultVideoUrl: '/videos/exercise-guide/individual_finger_bend.mp4',
    defaultVideoMimeType: 'video/mp4',
    videoDemonstratesSummary:
      'Demonstrates open hand start, isolating one finger, bending it gently toward the palm, straightening back to start, and 1 complete repetition.',
    safetyPrecautions: COMMON_SAFETY_PRECAUTIONS,
    educationalDisclaimer: EDUCATIONAL_GUIDE_DISCLAIMER,
    steps: [
      {
        stepNumber: 1,
        stepTitle: 'Step 1 – Starting Position',
        simpleInstructionEn:
          'Hold your hand comfortably open with all fingers extended and your wrist steady.',
        tamilExplanation:
          'Manikkattai nilaiyaga vaithu, ella viralgalaiyum vasathiyaga neetti kaiyai thirandhu pidikkavum. (மணிக்கட்டை நிலையாக வைத்து, எல்லா விரல்களையும் வசதியாக நீட்டி கையைத் திறந்து பிடிக்கவும்.)',
        correctHandMovement:
          'Face your palm toward the camera so each individual finger joint is clearly visible.',
        stepPrecaution: 'Keep your forearm supported or steady without tension.',
      },
      {
        stepNumber: 2,
        stepTitle: 'Step 2 – Select Finger',
        simpleInstructionEn:
          'Focus on the highlighted finger that needs to be exercised according to your doctor-approved plan.',
        tamilExplanation:
          'Maruthuvar parindhuraiththa kurippitta oru viralil mattum kavanam seluththavum. (மருத்துவர் பரிந்துரைத்த குறிப்பிட்ட ஒரு விரலில் மட்டும் கவனம் செலுத்தவும்.)',
        correctHandMovement:
          'Prepare to move only the selected finger while keeping the other fingers relaxed.',
        stepPrecaution: 'Do not exercise injured fingers unless cleared by your doctor.',
      },
      {
        stepNumber: 3,
        stepTitle: 'Step 3 – Bend',
        simpleInstructionEn:
          'Slowly bend the selected finger down toward your palm while keeping the other fingers as relaxed as possible.',
        tamilExplanation:
          'Thervu seidha viralai mattum methuvaaga ullangkaiyai nokki valaikkavum; matra viralgalai ilaguvaga vaikkavum. (தேர்வு செய்த விரலை மட்டும் மெதுவாக உள்ளங்கையை நோக்கி வளைக்கவும்; மற்ற விரல்களை இலகுவாக வைக்கவும்.)',
        correctHandMovement:
          'Bend smoothly at the middle and base joints only as far as comfortable.',
        stepPrecaution: 'Stop immediately if you feel sharp pain or tendon catching.',
      },
      {
        stepNumber: 4,
        stepTitle: 'Step 4 – Straighten',
        simpleInstructionEn:
          'Slowly straighten the selected finger back up to its comfortable straight position.',
        tamilExplanation:
          'Valaiththa viralai methuvaaga meendum neraaga nimirththavum. (வளைத்த விரலை மெதுவாக மீண்டும் நேராக நிமிர்த்தவும்.)',
        correctHandMovement:
          'Lift the finger smoothly in control without snapping or jerking.',
        stepPrecaution: 'Do not hyperextend the finger backward.',
      },
      {
        stepNumber: 5,
        stepTitle: 'Step 5 – Repeat',
        simpleInstructionEn:
          'Repeat for the remaining fingers only as instructed in your doctor-approved exercise plan.',
        tamilExplanation:
          'Maruthuvar angikaritha thittappadi mattum matra viralgalukku indha payirchiyai thodaravum. (மருத்துவர் அங்கீகரித்த திட்டப்படி மட்டும் மற்ற விரல்களுக்கு இந்தப் பயிற்சியைத் தொடரவும்.)',
        correctHandMovement:
          'Complete only your prescribed repetitions per finger before resting.',
        stepPrecaution: 'Do not add extra fingers or extra repetitions beyond your approved plan.',
      },
    ],
  },
};
