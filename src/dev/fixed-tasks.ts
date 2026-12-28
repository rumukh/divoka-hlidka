import type { Lesson, Task, TaskRequest } from '../learn/types';
import type { TaskSource } from '../game/types';

const t = (cs: string, en: string): { cs: string; en: string } => ({ cs, en });

/** Fixed tasks for pictures and for tests of the flight that do not need the learning core. */
export class FixedTasks implements TaskSource {
  reports = 0;

  next(request: TaskRequest): Task {
    const base = {
      skill: request.skills[0] as Task['skill'],
      tier: 1 as const,
      key: 'fixed',
      hints: [{ text: t('Rozlož si 7 na 5 a 2.', 'Split 7 into 5 and 2.'), figure: { kind: 'numberline' as const, from: 20, to: 45, step: 5, labels: [20, 25, 30, 35, 40, 45], jumps: [{ from: 25, to: 30, label: '+ 5' }, { from: 30, to: 32, label: '+ 2' }] } }],
      solution: { text: t('25 + 7 = 32', '25 + 7 = 32') },
    };
    switch (request.mechanic) {
      case 'pick':
        return { ...base, mechanic: 'pick', prompt: t('25 + 7 = □', '25 + 7 = □'), options: [{ label: '31' }, { label: '32' }, { label: '22' }], correct: 1 };
      case 'gates':
        return {
          ...base,
          mechanic: 'gates',
          prompt: t('Kde je obarvená jedna třetina?', 'Where is one third coloured?'),
          options: [
            { label: '', figure: { kind: 'fraction', form: 'circle', parts: 4, filled: 1 } },
            { label: '', figure: { kind: 'fraction', form: 'circle', parts: 3, filled: 1 } },
            { label: '', figure: { kind: 'fraction', form: 'circle', parts: 2, filled: 1 } },
          ],
          correct: 1,
        };
      case 'tunnel':
        return { ...base, mechanic: 'tunnel', prompt: t('Číslo 24 je třikrát větší než 8.', '24 is three times 8.'), truth: true };
      case 'chain':
        return { ...base, mechanic: 'chain', prompt: t('Pokračuj v řadě.', 'Continue the sequence.'), given: [6, 12, 18], rows: [24, 30, 36, 42].map((v) => ({ options: [v - 1, v, v + 4], correct: 1 })) };
      case 'hunt':
        return { ...base, mechanic: 'hunt', prompt: t('Chytej násobky 6.', 'Catch multiples of 6.'), items: [12, 15, 24, 33, 42, 20, 54, 47, 8].map((v) => ({ label: String(v), good: v % 6 === 0 })) };
      case 'lock':
        return { ...base, mechanic: 'lock', prompt: t('Myslím si číslo. Když přičtu 8, dostanu 20.', 'I think of a number. When I add 8, I get 20.'), answer: 12 };
    }
  }

  lessonDue(): Lesson | undefined {
    return undefined;
  }

  markTaught(): void {}

  report(): [] {
    this.reports++;
    return [];
  }
}
