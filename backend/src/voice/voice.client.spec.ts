import { VoiceClient } from './voice.client';

/** gemini-live-1's reply text, fragment by fragment, as measured. */
const FRAGMENTS = [
  'Sure! At Mple, ',
  'I focus',
  ' on building',
  ' and scaling our core',
  ' software systems to ensure',
  ' everything runs smoothly.',
  ' My day-to-day',
  ' involves collaborating',
  ' with the product team',
  ' to design new features',
  ' and optimize performance.',
];

describe('VoiceClient phrase cutting', () => {
  it('speaks short phrases as soon as they are complete', async () => {
    const client = new VoiceClient();
    const spoken: string[] = [];
    jest
      .spyOn(
        client as unknown as { speak: (t: string) => Promise<void> },
        'speak',
      )
      .mockImplementation((text: string) => {
        spoken.push(text);
        return Promise.resolve();
      });

    for (const fragment of FRAGMENTS) client.push(fragment);
    client.end();
    await new Promise((resolve) => setImmediate(resolve));

    expect(spoken).toEqual([
      'Sure!',
      'At Mple, I focus on building and scaling our core',
      'software systems to ensure everything runs smoothly.',
      'My day-to-day involves collaborating with the product team',
      'to design new features and optimize performance.',
    ]);
    // Every phrase is short: no waiting for long sentences in real time.
    for (const phrase of spoken)
      expect(phrase.split(' ').length).toBeLessThanOrEqual(10);
  });
});
