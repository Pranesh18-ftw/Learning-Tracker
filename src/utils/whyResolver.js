/**
 * whyResolver.js
 *
 * System Integration Pass — Global "Why" Resolver (Prompt #19)
 *
 * Traces:
 * CURRENT TASK
 *      ↓
 * WHY AM I DOING THIS?
 *      ↓
 * CAPABILITY
 *      ↓
 * TRAJECTORY
 */

import { resolveTrajectoryDestination, ROLE_CAPABILITY_CLUSTERS } from './trajectoryResolver';

/**
 * Resolves the "Why" trace for any given learning task or concept
 */
export function resolveTaskWhyTrace(taskOrSubtask) {
  if (!taskOrSubtask) return null;

  const destination = resolveTrajectoryDestination();
  const taskName = (taskOrSubtask.name || taskOrSubtask.taskName || '').toLowerCase();
  const desc = (taskOrSubtask.description || '').toLowerCase();
  const searchCorpus = `${taskName} ${desc}`;

  // Find matching capability in role clusters
  const subject = taskOrSubtask.subjectName || '';
  const clusters = /embedded|electronics|circuits|firmware/i.test(subject)
    ? ROLE_CAPABILITY_CLUSTERS['embedded systems']
    : /software|programming|python/i.test(subject) ? ROLE_CAPABILITY_CLUSTERS['software & systems'] : [];
  for (const cluster of clusters) {
    for (const cap of cluster.capabilities) {
      const isMatch = (cap.conceptMatch || []).some(m => searchCorpus.includes(m.toLowerCase()));
      if (isMatch) {
        return {
          conceptName: taskOrSubtask.name || taskOrSubtask.taskName,
          capabilityName: cap.name,
          clusterName: cluster.clusterName,
          whyItMatters: cap.whyItMatters,
          targetRole: destination.primaryRole || subject || 'Your learning goal',
          targetTimeline: destination.targetTimeline || 'At your pace'
        };
      }
    }
  }

  // Fallback grounded trace based on domain
  return {
    conceptName: taskOrSubtask.name || taskOrSubtask.taskName || 'Practice',
    capabilityName: taskOrSubtask.taskName || 'Practice',
    clusterName: subject || 'Your topic',
    whyItMatters: taskOrSubtask.whyItMatters || 'Try it from memory to find out which step needs more practice.',
    targetRole: destination.primaryRole || subject || 'Your learning goal',
    targetTimeline: destination.targetTimeline || 'At your pace'
  };
}
