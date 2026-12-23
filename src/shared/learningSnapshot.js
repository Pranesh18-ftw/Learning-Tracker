import { validateRoadmapShape, validateSessionsShape, validateTaskCompletionsShape, validateLearningPlanShape } from '../utils/storageValidators';

const validators = {
  roadmap: validateRoadmapShape,
  sessions: validateSessionsShape,
  learningTracker_taskCompletions: validateTaskCompletionsShape,
  learningPlan: validateLearningPlanShape,
  notes: data => ({ valid: data.every(note => note && typeof note === 'object') })
};
export const learningKeys = Object.keys(validators);

export function validSnapshot(snapshot) {
  return snapshot && Object.keys(snapshot).length === learningKeys.length && learningKeys.every(key => {
    if (!Array.isArray(snapshot[key])) return false;
    const result = validators[key](snapshot[key]);
    return result.valid && !result.hadCorruptedItems && (!result.data || result.data.length === snapshot[key].length);
  }) && snapshot.sessions.every(session => !session.companionTelemetry);
}
