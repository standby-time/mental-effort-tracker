// ============================================================
// App.tsx
// Mental Effort Tracker - Main Application File
// Experimental Procedure: SNAP Cognitive Task (4 difficulty levels × 3 rounds) -> COGED Cognitive Effort Discounting Task
// ============================================================


// ============================================================
// Module 1: Import Area
// ============================================================

// (1) React Core: State Management / Side Effects / Ref
import React, { useState, useEffect, useRef } from 'react';

// (2) React Native UI Base Components
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  SafeAreaView,
  Animated,
  Alert,
} from 'react-native';

// (3) Data Storage: Local Persistence + MySQL Upload
import { StorageManager } from './StorageManager.ts';
import AsyncStorage from '@react-native-async-storage/async-storage';

// (4) Notification Feature: Scheduled reminders for experiment participants
import notifee, {
  TriggerType,
  AndroidImportance,
  RepeatFrequency,
} from '@notifee/react-native';


// ============================================================
// Module 2: Type and Constant Definition Area (outside component to avoid recreation)
// ============================================================

// Enumeration of all stages in the page flow:
// COVER               -> Initial cover screen showing BEGIN SNAP-N button
// RULES               -> SNAP rules explanation page
// GAME                -> SNAP game in progress
// ROUND_RESULT        -> Single round results page (Round 1/2/3)
// SNAP_FINAL          -> Summary page after completing all three rounds of a difficulty level
// COGED_INSTRUCTIONS  -> Cognitive effort discounting task instructions page
// COGED_TASK          -> Cognitive effort discounting decision page (binary choice)
// COGED_SUMMARY       -> Summary page of all cognitive effort discounting decisions
// FINISHED            -> Full procedure end page
type Stage =
  | 'COVER'
  | 'RULES'
  | 'GAME'
  | 'ROUND_RESULT'
  | 'SNAP_FINAL'
  | 'COGED_INSTRUCTIONS'
  | 'COGED_TASK'
  | 'COGED_SUMMARY'
  | 'FINISHED';

// All card values (used for random card sequence generation)
const CARD_VALUES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

// Total number of cards per round
const TOTAL_CARDS_PER_ROUND = 14;

// 7-day notification schedule, indices 0-6 correspond to Monday through Sunday
// 3 time points per day, used with Notifee weekly repeat trigger
const WEEKLY_SCHEDULE: string[][] = [
  ['08:00', '12:00', '17:00'],  // Monday
  ['09:00', '13:00', '17:30'],  // Tuesday
  ['09:30', '14:00', '18:00'],  // Wednesday
  ['10:00', '14:30', '19:00'],  // Thursday
  ['10:30', '15:00', '20:00'],  // Friday
  ['11:00', '15:30', '21:00'],  // Saturday
  ['11:30', '16:00', '21:30'],  // Sunday
];


// ============================================================
// Main Component
// ============================================================
export default function App() {

  // ============================================================
  // Module 3: State Declaration Area
  // ============================================================

  // --- 3.1 Game Flow State ---
  const [stage, setStage] = useState<Stage>('COVER');   // Current page/stage
  const [nBack, setNBack] = useState(1);                 // Current SNAP difficulty level (1-4)
  const [round, setRound] = useState(1);                 // Current round (1-3)

  // --- 3.2 Game Data State ---
  const [cards, setCards] = useState<string[]>([]);      // Generated sequence of 14 cards for this round
  const [currentIndex, setCurrentIndex] = useState(-1); // Current card index being displayed (-1 means not started)

  // --- 3.3 Scoring State ---
  const [matchCount, setMatchCount] = useState(0);              // Correct snaps (SNAPPED!)
  const [missCount, setMissCount] = useState(0);                // Missed matches (Miss)
  const [wrongCount, setWrongCount] = useState(0);              // Incorrect snaps (Non-match)
  const [totalPossibleMatches, setTotalPossibleMatches] = useState(0); // Total match opportunities for this round

  // --- 3.4 UI Helper State ---
  const [feedback, setFeedback] = useState('');                 // Click feedback text (SNAPPED! / Miss / Non-match)
  const [hasSnappedThisCard, setHasSnappedThisCard] = useState(false); // Prevent double-clicking the same card

  // --- 3.5 Animation and Real-time Ref ---
  // fadeAnim: Controls card fade in/out animation, using useRef to avoid recreation
  const fadeAnim = useRef(new Animated.Value(0)).current;
  // hasSnappedRef: Read click state in real-time within setTimeout callback (useState has closure delay issues)
  const hasSnappedRef = useRef(false);

  // --- 3.6 COGED Cognitive Effort Discounting Task State ---
  const [cogedIndex, setCogedIndex] = useState(0);      // Current comparison group index (0=vs SNAP-2, 1=vs SNAP-3, 2=vs SNAP-4)
  const [offerAmount, setOfferAmount] = useState(1.00); // Current variable amount for SNAP-1 (adjusted via titration method)
  const [stepSize, setStepSize] = useState(0.5);        // Step size for each adjustment (halved each round)
  const [iteration, setIteration] = useState(0);        // Current titration round within comparison group (0-4, 5 total)
  const [cogedHistory, setCogedHistory] = useState<any[]>([]); // All decision records for summary page display

  // --- 3.7 Settings Page and Notification State ---
  const [showSettings, setShowSettings] = useState(false);  // Whether settings page is displayed
  const [hasScheduled, setHasScheduled] = useState(false);  // Whether notification plan has been activated
  const [pendingCount, setPendingCount] = useState(0);      // Number of data records pending upload locally


  // ============================================================
  // Module 4: Notification-Related Functions
  // ============================================================

  /**
   * toggleNotificationPlan
   * Toggle notification plan on/off
   * - On: Call scheduleWeeklyNotifications to register notifications and persist state
   * - Off: Cancel all notifications and update persisted state
   */
  const toggleNotificationPlan = async () => {
    try {
      if (hasScheduled) {
        await notifee.cancelAllNotifications();
        await AsyncStorage.setItem('is_notification_scheduled', 'false');
        setHasScheduled(false);
        Alert.alert('Stopped', 'All scheduled notifications have been cancelled.');
      } else {
        await scheduleWeeklyNotifications();
        await AsyncStorage.setItem('is_notification_scheduled', 'true');
        setHasScheduled(true);
      }
    } catch (error) {
      console.error('toggleNotificationPlan error:', error);
      Alert.alert('Error', 'Failed to update notification settings.');
    }
  };

  /**
   * scheduleWeeklyNotifications
   * Register notifications for the next 7 days according to WEEKLY_SCHEDULE
   * - 3 time points per day, each notification set to repeat weekly (WEEKLY)
   * - Use for...of instead of forEach to ensure await executes in correct order
   */
  const scheduleWeeklyNotifications = async () => {
    try {
      // Step 1: Request notification permissions (required for Android 13+)
      const permission = await notifee.requestPermission();
      if (permission.authorizationStatus === 0) {
        Alert.alert('Permission Denied', 'Please allow notifications in system settings.');
        return;
      }

      // Step 2: Clear old notifications to prevent duplicate registration
      await notifee.cancelAllNotifications();

      // Step 3: Create Android notification channel
      await notifee.createChannel({
        id: 'effort-tracker',
        name: 'Experiment Reminders',
        importance: AndroidImportance.HIGH,
      });

      // Step 4: Iterate through the next 7 days, registering notifications for 3 time points each day
      const now = new Date();
      for (let d = 0; d < 7; d++) {
        const targetDate = new Date(now);
        targetDate.setDate(now.getDate() + d);

        // getDay() returns 0 (Sunday) to 6 (Saturday), convert to 0 (Monday) to 6 (Sunday)
        const dayOfWeek = targetDate.getDay();
        const scheduleIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        const dayTimes = WEEKLY_SCHEDULE[scheduleIndex];

        for (let index = 0; index < dayTimes.length; index++) {
          const timeStr = dayTimes[index];
          const [hours, minutes] = timeStr.split(':').map(Number);
          const scheduledDate = new Date(targetDate);
          scheduledDate.setHours(hours, minutes, 0, 0);

          // Only register future time points, skip those that have already passed
          if (scheduledDate.getTime() > now.getTime()) {
            await notifee.createTriggerNotification(
              {
                id: `notif-${scheduleIndex}-${index}`,
                title: '🧠 Mental Effort Task',
                body: `It's ${timeStr}. Please record your current task feedback.`,
                android: {
                  channelId: 'effort-tracker',
                  pressAction: { id: 'default' },
                },
              },
              {
                type: TriggerType.TIMESTAMP,
                timestamp: scheduledDate.getTime(),
                alarmManager: true,
                repeatFrequency: RepeatFrequency.WEEKLY,
              } as any
            );
          }
        }
      }
      Alert.alert('Success', 'The 7-day experiment schedule has been synchronized.');
    } catch (error) {
      console.error('scheduleWeeklyNotifications error:', error);
      Alert.alert('Error', 'Notification scheduling failed. Please check your permission.');
    }
  };

  /**
   * refreshPendingCount
   * Read the number of data records pending upload locally from StorageManager and update UI display
   */
  const refreshPendingCount = async () => {
    try {
      const count = await StorageManager.getPendingCount();
      setPendingCount(count);
    } catch (err) {
      console.error('refreshPendingCount error:', err);
    }
  };


  // ============================================================
  // Module 5: Game Core Logic Functions
  // ============================================================

  /**
   * generateCards
   * Generate a sequence of 14 cards needed for one round of the game
   * - Each card has a 30% chance to match the card from nBack steps earlier (creating Match opportunities)
   * - Returns the total number of Match opportunities actually generated in this round
   */
  const generateCards = () => {
    let newCards: string[] = [];
    let matchCounter = 0;

    for (let i = 0; i < TOTAL_CARDS_PER_ROUND; i++) {
      if (i >= nBack && newCards[i - nBack] !== undefined && Math.random() < 0.3) {
        newCards.push(newCards[i - nBack]);
        matchCounter++;
      } else {
        const randomValue = CARD_VALUES[Math.floor(Math.random() * CARD_VALUES.length)];
        newCards.push(randomValue);
      }
    }

    setCards(newCards);
    setTotalPossibleMatches(matchCounter);
    return matchCounter;
  };

  /**
   * handleStartGame
   * Start or reset a round of the game
   * - Regenerate card sequence, reset all scores and states, switch to game page
   * - Called by the "NEXT" button on the RULES page and round transitions
   */
  const handleStartGame = () => {
    generateCards();
    setMatchCount(0);
    setMissCount(0);
    setWrongCount(0);
    setFeedback('');
    setHasSnappedThisCard(false);
    hasSnappedRef.current = false;
    setStage('GAME');
    setCurrentIndex(0);
  };

  /**
   * handleSnap
   * Handle the logic for determining when the player clicks the SNAP button
   * - Correct (Match): Record SNAPPED!, matchCount + 1
   * - Incorrect (Non-match): Record Non-match, wrongCount + 1
   * - Each card can only be clicked once
   */
  const handleSnap = () => {
    if (hasSnappedThisCard || stage !== 'GAME') return;

    setHasSnappedThisCard(true);
    hasSnappedRef.current = true;

    const isMatch = currentIndex >= nBack && cards[currentIndex] === cards[currentIndex - nBack];
    if (isMatch) {
      setFeedback('SNAPPED!');
      setMatchCount(prev => prev + 1);
    } else {
      setFeedback('Non-match');
      setWrongCount(prev => prev + 1);
    }
  };

  /**
   * handleNextStep
   * Navigation logic after a single round ends (called by the results page button)
   * - Save this round's SNAP data locally and trigger upload automatically
   * - If less than 3 rounds: proceed to the next round
   * - If 3 rounds completed: navigate to level summary page (SNAP_FINAL)
   */
  const handleNextStep = () => {
    StorageManager.saveData({
      type:       'SNAP_GAME',
      nBack:       nBack,
      round:       round,
      matchCount:  matchCount,
      missCount:   missCount,
      wrongCount:  wrongCount,
    });

    if (round < 3) {
      setRound(prev => prev + 1);
      handleStartGame();
    } else {
      setStage('SNAP_FINAL');
    }
  };

  /**
   * handleFinishLevel
   * Navigation logic when clicking "Continue" on the level summary page
   * - After SNAP-1/2/3 completion: proceed to next difficulty level, reset rounds, return to cover
   * - After SNAP-4 completion: enter COGED cognitive effort discounting task
   */
  const handleFinishLevel = () => {
    if (nBack < 4) {
      setNBack(prev => prev + 1);
      setRound(1);
      setStage('COVER');
    } else {
      setStage('COGED_INSTRUCTIONS');
    }
  };

  /**
   * handleCogedChoice
   * Handle each binary decision made by the player in the COGED task
   * - Record choice history in cogedHistory (for summary page display)
   * - Save decision data locally and trigger upload
   * - Adjust amount via titration method:
   *   Choose EASY -> decrease amount (current SNAP-1 amount is sufficiently attractive)
   *   Choose HARD -> increase amount (current SNAP-1 amount is not attractive enough)
   * - After 5 decisions, proceed to next comparison group; after all complete, navigate to summary page
   */
  const handleCogedChoice = (choice: 'EASY' | 'HARD') => {
    const targetN = [2, 3, 4][cogedIndex];

    // Record to history (for display on COGED_SUMMARY page)
    setCogedHistory(prev => [...prev, {
      easyAmount: offerAmount.toFixed(2),
      hardAmount: '2.00',
      targetN:    targetN,
      userChoice: choice,
    }]);

    // Save decision data locally and trigger upload
    StorageManager.saveData({
      type:        'COGED_CHOICE',
      iteration:   iteration,
      offerAmount: offerAmount,
      choice:      choice,
      targetNBack: [2, 3, 4][cogedIndex],
    });

    // Adjust amount via titration method, step size halved each round
    const newAmount = choice === 'EASY' ? offerAmount - stepSize : offerAmount + stepSize;
    const nextIteration = iteration + 1;

    if (nextIteration < 5) {
      setOfferAmount(newAmount);
      setStepSize(stepSize / 2);
      setIteration(nextIteration);
    } else {
      if (cogedIndex < 2) {
        // Proceed to next comparison group, reset parameters
        setCogedIndex(prev => prev + 1);
        setOfferAmount(1.00);
        setStepSize(0.5);
        setIteration(0);
      } else {
        // All comparison groups complete, navigate to summary page
        setStage('COGED_SUMMARY');
      }
    }
  };


  // ============================================================
  // Module 6: Side Effects Area (useEffect)
  // ============================================================

  /**
   * Game Engine: SNAP automatic card switching logic
   * Listen to changes in currentIndex and stage to drive game rhythm:
   * 1. When each new card appears: reset click state, trigger fade-in animation (300ms)
   * 2. After 2 seconds: determine if Miss occurred, execute fade-out animation (200ms) and switch to next card
   * 3. After the last card ends: navigate to results page (ROUND_RESULT)
   */
  useEffect(() => {
    let timer: any;

    if (stage === 'GAME' && currentIndex >= 0 && currentIndex < TOTAL_CARDS_PER_ROUND) {
      setHasSnappedThisCard(false);
      hasSnappedRef.current = false;
      setFeedback('');

      // Card appears: fade-in animation
      fadeAnim.setValue(0);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();

      timer = setTimeout(() => {
        // Miss determination: Match card but player did not click
        const isMatch = currentIndex >= nBack && cards[currentIndex] === cards[currentIndex - nBack];
        if (isMatch && !hasSnappedRef.current) {
          setMissCount(prev => prev + 1);
          setFeedback('Miss');
        }

        if (currentIndex < TOTAL_CARDS_PER_ROUND - 1) {
          // Card disappears: fade-out animation, then switch to next card
          Animated.timing(fadeAnim, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }).start(() => {
            setCurrentIndex(prev => prev + 1);
          });
        } else {
          setStage('ROUND_RESULT');
        }
      }, 2000);
    }

    return () => clearTimeout(timer);
  }, [currentIndex, stage]);

  /**
   * Initialization: Read notification status when App starts
   * - If notifications were previously enabled, automatically re-register (to prevent notification loss after phone restart)
   * - Empty dependency array, executes only once when App is first mounted
   */
  useEffect(() => {
    const loadStatus = async () => {
      try {
        const savedStatus = await AsyncStorage.getItem('is_notification_scheduled');
        const isScheduled = savedStatus === 'true';
        setHasScheduled(isScheduled);

        if (isScheduled) {
          await scheduleWeeklyNotifications();
        }
      } catch (e) {
        console.error('loadStatus error:', e);
      }
    };
    loadStatus();
  }, []);


  // ============================================================
  // Module 7: Page Render Functions
  // ============================================================

  // Cover page (COVER): Displays title and start button
  const renderCover = () => (
    <View style={styles.centerContainer}>
      <Text style={styles.title}>SNAP!</Text>
      <TouchableOpacity style={styles.button} onPress={() => setStage('RULES')}>
        <Text style={styles.buttonText}>BEGIN SNAP-{nBack}</Text>
      </TouchableOpacity>
    </View>
  );

  // Rules explanation page (RULES): Explains N-Back rules, click NEXT to start the game
  const renderRules = () => (
    <View style={styles.contentContainer}>
      <Text style={styles.header}>SNAP-{nBack} Instructions</Text>
      <Text style={styles.instructions}>
        Press 'SNAP' when the current card matches the one that appeared{' '}
        <Text style={{ fontWeight: 'bold' }}>{nBack} card(s) ago</Text>.
      </Text>
      <Text style={styles.instructions}>
        Do not SNAP without a match. Each card stays for 2 seconds.
      </Text>
      <TouchableOpacity style={styles.button} onPress={handleStartGame}>
        <Text style={styles.buttonText}>NEXT</Text>
      </TouchableOpacity>
    </View>
  );

  // Game in progress page (GAME): Displays current card, feedback text, and SNAP button
  const renderGame = () => (
    <View style={styles.centerContainer}>
      {/* Feedback area: fixed height to prevent layout shifting */}
      <View style={{ minHeight: 60, justifyContent: 'center', marginBottom: 10 }}>
        {feedback !== '' && (
          <Text style={[
            styles.header,
            { color: feedback === 'SNAPPED!' ? '#2ecc71' : '#e74c3c' },
          ]}>
            {feedback}
          </Text>
        )}
      </View>

      {/* Card face: opacity controlled by fadeAnim for fade in/out */}
      <Animated.View style={[styles.placeholderCard, { opacity: fadeAnim }]}>
        <Text style={{ fontSize: 100, fontWeight: 'bold', color: '#333' }}>
          {cards[currentIndex]}
        </Text>
      </Animated.View>

      <TouchableOpacity
        style={[styles.button, { backgroundColor: '#e74c3c', marginTop: 40 }]}
        onPress={handleSnap}
      >
        <Text style={styles.buttonText}>SNAP</Text>
      </TouchableOpacity>
    </View>
  );

  // Single round results page (ROUND_RESULT): Displays Hits / Misses / False Alarms and accuracy
  const renderResult = () => {
    const denominator = matchCount + missCount;
    const calculatedMatchAcc = denominator > 0
      ? ((matchCount / denominator) * 100).toFixed(1)
      : '0.0';
    const totalSilentTrials = TOTAL_CARDS_PER_ROUND - denominator;
    const calculatedNonMatchAcc = totalSilentTrials > 0
      ? (((totalSilentTrials - wrongCount) / totalSilentTrials) * 100).toFixed(1)
      : '100.0';

    return (
      <View style={styles.contentContainer}>
        <Text style={styles.header}>Round {round} Results</Text>
        <View style={styles.resultCard}>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Hits:</Text>
            <Text style={[styles.resultValue, { color: '#2ecc71' }]}>
              {matchCount} / {denominator}
            </Text>
          </View>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Misses (Forgotten):</Text>
            <Text style={[styles.resultValue, { color: '#e67e22' }]}>{missCount}</Text>
          </View>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>False Alarms (Wrong):</Text>
            <Text style={[styles.resultValue, { color: '#e74c3c' }]}>{wrongCount}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.scoreSection}>
            <Text style={styles.accuracyText}>Match Accuracy: {calculatedMatchAcc}%</Text>
            <Text style={styles.accuracyText}>Non-match Accuracy: {calculatedNonMatchAcc}%</Text>
          </View>
        </View>
        <TouchableOpacity style={[styles.button, { marginTop: 30 }]} onPress={handleNextStep}>
          <Text style={styles.buttonText}>
            {round < 3 ? 'NEXT ROUND' : 'FINISH'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  // Level completion summary page (SNAP_FINAL): Guides to next level or COGED task
  const renderSnapFinal = () => (
    <View style={styles.contentContainer}>
      <Text style={styles.gameOverTitle}>SNAP-{nBack} Completed!</Text>
      <Text style={styles.gameOverDescription}>
        You have finished all 3 rounds of this level.
        {'\n\n'}
        {nBack < 4
          ? `Ready to challenge SNAP-${nBack + 1}?`
          : 'You have completed the entire SNAP series!'}
      </Text>
      <TouchableOpacity style={styles.button} onPress={handleFinishLevel}>
        <Text style={styles.buttonText}>
          {nBack < 4 ? 'NEXT LEVEL' : 'CONTINUE TO PREFERENCE TASK'}
        </Text>
      </TouchableOpacity>
    </View>
  );

  // COGED task instructions page (COGED_INSTRUCTIONS): Explains preference task rules
  const renderCogedInstructions = () => (
    <View style={styles.contentContainer}>
      <Text style={styles.header}>Preference Task</Text>
      <Text style={styles.instructions}>
        Now, choose between a <Text style={{ fontWeight: 'bold' }}>Variable Reward</Text> for
        SNAP-1 and a <Text style={{ fontWeight: 'bold' }}>Fixed $2.00</Text> for harder levels.
      </Text>
      <TouchableOpacity
        style={styles.button}
        onPress={() => {
          setCogedIndex(0);
          setOfferAmount(1.00);
          setStage('COGED_TASK');
        }}
      >
        <Text style={styles.buttonText}>BEGIN TASK</Text>
      </TouchableOpacity>
    </View>
  );

  // COGED decision page (COGED_TASK): Left side SNAP-1 variable amount, right side fixed $2.00 harder level
  const renderCogedTask = () => {
    const targetN = [2, 3, 4][cogedIndex];
    return (
      <View style={styles.contentContainer}>
        <Text style={[styles.header, { marginBottom: 40 }]}>Which would you prefer?</Text>
        <View style={styles.cogedRow}>
          <TouchableOpacity style={styles.cogedButton} onPress={() => handleCogedChoice('EASY')}>
            <Text style={styles.cogedAmount}>${offerAmount.toFixed(2)}</Text>
            <Text style={styles.cogedLabel}>for SNAP-1</Text>
          </TouchableOpacity>
          <Text style={styles.orText}>OR</Text>
          <TouchableOpacity
            style={[styles.cogedButton, { backgroundColor: '#3498db' }]}
            onPress={() => handleCogedChoice('HARD')}
          >
            <Text style={styles.cogedAmount}>$2.00</Text>
            <Text style={styles.cogedLabel}>for SNAP-{targetN}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // COGED summary page (COGED_SUMMARY): Displays all decisions, randomly highlights one as final result
  const renderCogedSummary = () => {
    const randomIndex = Math.floor(Math.random() * cogedHistory.length);
    return (
      <SafeAreaView style={styles.contentContainer}>
        <Text style={styles.header}>Results</Text>
        <Text style={styles.instructions}>
          We will now select one of the choices you made at random to complete.
        </Text>
        <Text style={[styles.header, { fontSize: 20, marginTop: 10 }]}>Choices</Text>
        <View style={styles.summaryGrid}>
          {cogedHistory.map((item, index) => (
            <View
              key={index}
              style={[
                styles.summaryItem,
                index === randomIndex && { backgroundColor: '#d1ecf1' },
              ]}
            >
              <Text style={styles.summaryText}>
                {item.userChoice === 'EASY'
                  ? `SNAP-1 for £${item.easyAmount}`
                  : `SNAP-${item.targetN} for £${item.hardAmount}`}
              </Text>
            </View>
          ))}
        </View>
        <TouchableOpacity
          style={[styles.button, { marginTop: 30, backgroundColor: '#eee' }]}
          onPress={() => setStage('FINISHED')}
        >
          <Text style={[styles.buttonText, { color: '#333' }]}>NEXT</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  };

  // Full procedure end page (FINISHED): Thanks for participation, provides restart button
  const renderGameOver = () => (
    <View style={styles.contentContainer}>
      <View style={styles.centerGameOverContent}>
        <Text style={styles.gameOverTitle}>🎉 ALL TASKS COMPLETE</Text>
        <Text style={styles.gameOverDescription}>
          Thank you for participating in the study.
        </Text>
        <TouchableOpacity
          style={[styles.button, { marginTop: 20 }]}
          onPress={() => {
            setNBack(1);
            setRound(1);
            setStage('COVER');
          }}
        >
          <Text style={styles.buttonText}>RESTART FROM BEGINNING</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // Settings page (Settings): Notification plan toggle + Manual data upload
  const renderSettings = () => {
    const handleManualUpload = async () => {
      try {
        const result = await StorageManager.syncToServer();
        await refreshPendingCount();
        Alert.alert('Upload Result', `Success: ${result.success}  Failed: ${result.failed}`);
      } catch (err) {
        console.error('handleManualUpload error:', err);
        Alert.alert('Error', String(err));
      }
    };

    return (
      <View style={styles.contentContainer}>
        <Text style={styles.header}>Settings</Text>

        {/* Notification plan card */}
        <View style={styles.resultCard}>
          <Text style={styles.resultLabel}>7-Day Notification Plan</Text>
          <Text style={{ color: '#bdc3c7', fontSize: 13, marginTop: 8, marginBottom: 20 }}>
            Status: {hasScheduled ? '✅ Active (Weekly Cycle)' : '❌ Inactive'}
          </Text>
          <TouchableOpacity
            style={[styles.button, {
              backgroundColor: hasScheduled ? '#e74c3c' : '#2ecc71',
              width: '100%',
            }]}
            onPress={toggleNotificationPlan}
          >
            <Text style={styles.buttonText}>
              {hasScheduled ? 'STOP PLAN' : 'START 7-DAY PLAN'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Data upload card */}
        <View style={[styles.resultCard, { marginTop: 20 }]}>
          <Text style={styles.resultLabel}>Data Upload</Text>
          <Text style={{ color: '#bdc3c7', fontSize: 13, marginTop: 8, marginBottom: 20 }}>
            Pending records: {pendingCount}
          </Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: '#3498db', width: '100%' }]}
            onPress={handleManualUpload}
          >
            <Text style={styles.buttonText}>UPLOAD NOW</Text>
          </TouchableOpacity>
        </View>

        {/* Back button */}
        <TouchableOpacity
          style={[styles.button, {
            marginTop: 40,
            backgroundColor: '#333',
            borderWidth: 1,
            borderColor: '#fff',
            width: '100%',
          }]}
          onPress={() => setShowSettings(false)}
        >
          <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>BACK</Text>
        </TouchableOpacity>
      </View>
    );
  };


  // ============================================================
  // Module 8: Main Render Entry
  // ============================================================
  return (
    <SafeAreaView style={styles.container}>

      {/* Settings entry button: hidden during game, displayed in top right corner on other pages */}
      {!showSettings && stage !== 'GAME' && stage !== 'COGED_TASK' && (
        <TouchableOpacity
          style={{
            position: 'absolute',
            top: 50,
            right: 25,
            zIndex: 9999,
            padding: 10,
          }}
          onPress={() => {
            setShowSettings(true);
            refreshPendingCount();
          }}
        >
          <Text style={{ color: '#aaa', fontSize: 16 }}>⚙️ Settings</Text>
        </TouchableOpacity>
      )}

      {/* Page routing: showSettings takes priority, otherwise render corresponding page based on stage */}
      {showSettings ? (
        renderSettings()
      ) : (
        <>
          {stage === 'COVER'              && renderCover()}
          {stage === 'RULES'              && renderRules()}
          {stage === 'GAME'               && renderGame()}
          {stage === 'ROUND_RESULT'       && renderResult()}
          {stage === 'SNAP_FINAL'         && renderSnapFinal()}
          {stage === 'COGED_INSTRUCTIONS' && renderCogedInstructions()}
          {stage === 'COGED_TASK'         && renderCogedTask()}
          {stage === 'COGED_SUMMARY'      && renderCogedSummary()}
          {stage === 'FINISHED'           && renderGameOver()}
        </>
      )}

    </SafeAreaView>
  );
}


// ============================================================
// Module 9: Stylesheet
// ============================================================
const styles = StyleSheet.create({

  // --- Containers ---
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  contentContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
    backgroundColor: '#F5F5F5',
  },
  centerGameOverContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },

  // --- Text ---
  title: {
    fontSize: 48,
    fontWeight: 'bold',
    marginBottom: 40,
    color: '#333',
  },
  header: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  instructions: {
    fontSize: 18,
    lineHeight: 28,
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
  },
  gameOverTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 10,
    width: '100%',
  },
  gameOverDescription: {
    fontSize: 16,
    lineHeight: 24,
    color: '#666',
    textAlign: 'center',
    marginBottom: 40,
    paddingHorizontal: 20,
  },

  // --- Buttons ---
  button: {
    backgroundColor: '#2ecc71',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 10,
    marginTop: 20,
    width: '80%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
  },

  // --- Playing Card ---
  placeholderCard: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 200,
    height: 280,
    marginVertical: 40,
    borderWidth: 2,
    borderColor: '#ddd',
    borderRadius: 15,
    backgroundColor: '#fff',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },

  // --- Results Card ---
  resultCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 10,
  },
  resultLabel: {
    fontSize: 16,
    color: '#666',
  },
  resultValue: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  divider: {
    height: 1,
    backgroundColor: '#eee',
    marginVertical: 15,
  },
  scoreSection: {
    alignItems: 'center',
  },
  accuracyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#34495e',
    marginVertical: 5,
  },

  // --- COGED Task ---
  cogedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  cogedButton: {
    flex: 1,
    backgroundColor: '#2ecc71',
    padding: 20,
    borderRadius: 15,
    alignItems: 'center',
    minHeight: 150,
    justifyContent: 'center',
  },
  cogedAmount: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
  },
  cogedLabel: {
    fontSize: 14,
    color: '#fff',
    marginTop: 5,
  },
  orText: {
    marginHorizontal: 15,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#999',
  },

  // --- COGED Summary ---
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 20,
    width: '100%',
  },
  summaryItem: {
    padding: 5,
    margin: 2,
    borderRadius: 4,
  },
  summaryText: {
    fontSize: 12,
    color: '#333',
    fontFamily: 'monospace',
  },
});