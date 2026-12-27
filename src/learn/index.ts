/** The learning core of Divoká hlídka: tasks, lessons and the learner model. */

export * from './types';
export { GENERATORS } from './generators';
export { SKILL_INFO, STAR_MAP, STRAND_INFO, SUBJECT_NAME, TIERS, skillsOf, skillsWith, strandOf, subjectOf, supports } from './curriculum';
export type { StrandInfo } from './curriculum';
export { LESSONS, lessonFor } from './lessons';
export { Learner, PAGE_READ, REVIEW_DAYS, WORD_DAYS, emptyLearnState } from './learner';
export type { SkillStatus, SkillView } from './learner';
export { PAGES, pageOf } from './pages';
export type { Page } from './pages';
export { toSpeech } from './speech';
