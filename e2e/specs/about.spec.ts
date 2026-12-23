import { $, $$, expect } from '@wdio/globals';
import { openAbout, signIn } from '../support/app.ts';

// The licence texts are a file of their own that the app loads when it is asked to, so this also shows that the built
// app has it and that the content security policy allows it.
describe('the About screen', () => {
  before(signIn);

  it('shows the licence texts of the third-party code', async () => {
    await openAbout();
    await $('button=Show licences').click();
    const entry = $('//li[.//summary[starts-with(normalize-space(.), "svelte ")]]');
    await entry.$('summary').click();
    await expect(entry.$('pre')).toHaveText(expect.stringContaining('Permission is hereby granted, free of charge'));
    await expect($$('[data-testid="third-party-list"] pre')).toBeElementsArrayOfSize(1);
  });
});
