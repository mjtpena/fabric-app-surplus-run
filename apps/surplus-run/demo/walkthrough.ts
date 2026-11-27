import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  title: 'Surplus Run — Food Donation Routing',
  scenes: [
    {
      id: 'lantern-map',
      say: [
        'After a winter fair or catering order, good food often spoils while organisers phone charities that have already closed.',
      ],
      run: async (h) => {
        await h.goto('/');
        await h.page.getByTestId('lantern-map-svg').waitFor();
        await h.pause(1500);
      },
    },
    {
      id: 'centrepiece',
      say: [
        'Surplus Run turns the town into a lantern route: donor windows glow with halos sized to their safe-until time, and charity lamp posts brighten with remaining fridge capacity.',
      ],
      run: async (h) => {
        await h.spotlight(h.page.getByTestId('time-slider'), 1200);
        await h.pause(1200);
      },
    },
    {
      id: 'lens-switch',
      say: [
        'Switching to the Chilled lens separates cold-box items subject to the two-hour rule from ambient crates.',
      ],
      run: async (h) => {
        await h.click(h.page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Chilled/i }));
        await h.pause(1500);
      },
    },
    {
      id: 'today-focus',
      say: [
        'The Today panel ranks urgent posts expiring in under ninety minutes alongside charities closing soon with a delivery en route.',
      ],
      run: async (h) => {
        await h.click(h.page.getByRole('button', { name: /Braised parsnip/i }).first());
        await h.pause(1500);
      },
    },
    {
      id: 'view-as',
      say: [
        'Flipping to the Driver view enlarges the next stop on the active van route and dims unrelated sites.',
      ],
      run: async (h) => {
        await h.click(h.page.getByRole('radiogroup', { name: /View as/i }).getByRole('radio', { name: /Driver/i }));
        await h.pause(1500);
      },
    },
    {
      id: 'matching-desk',
      say: [
        'At the Matching desk, every charity is checked against category, fridge, opening hours, safety margin, and allergen labels.',
        'An unlabelled prepared terrine is blocked automatically with the exact reason shown.',
      ],
      run: async (h) => {
        await h.click(h.page.getByRole('link', { name: /Matching Desk/i }));
        await h.page.getByTestId('match-card-sur-04').waitFor();
        await h.scrollTo(h.page.getByTestId('match-card-sur-04'));
        await h.pause(1800);
      },
    },
    {
      id: 'receipts',
      say: [
        'Every delivered lot generates a donor receipt recording kilograms, meals at 0.54 kg per meal, and exact minutes out of temperature.',
      ],
      run: async (h) => {
        await h.click(h.page.getByRole('link', { name: /Receipts/i }));
        await h.pause(1500);
      },
    },
  ],
};
