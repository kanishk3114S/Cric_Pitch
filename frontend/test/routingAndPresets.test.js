import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

function getViewFromPath(pathname) {
  const path = typeof pathname === 'string' ? pathname : '/';
  const clean = path.toLowerCase().replace(/\/$/, '') || '/';

  if (clean === '/' || clean === '/home') return 'landing';
  if (clean === '/hub') return 'hub';
  if (clean === '/research') return 'research';
  if (clean === '/script') return 'script';
  if (clean === '/privacy') return 'privacy';
  if (clean === '/terms') return 'terms';
  return '404';
}

function getPathFromView(view) {
  switch (view) {
    case 'landing': return '/';
    case 'hub': return '/hub';
    case 'research': return '/research';
    case 'script': return '/script';
    case 'privacy': return '/privacy';
    case 'terms': return '/terms';
    default: return '/';
  }
}

describe('Frontend SPA Routing & Presets Suite', () => {
  describe('View Mapping from URL Path', () => {
    it('maps root and /home to landing view', () => {
      assert.strictEqual(getViewFromPath('/'), 'landing');
      assert.strictEqual(getViewFromPath('/home'), 'landing');
      assert.strictEqual(getViewFromPath('/home/'), 'landing');
    });

    it('maps /hub to hub view', () => {
      assert.strictEqual(getViewFromPath('/hub'), 'hub');
      assert.strictEqual(getViewFromPath('/hub/'), 'hub');
    });

    it('maps /research and /script to workspace views', () => {
      assert.strictEqual(getViewFromPath('/research'), 'research');
      assert.strictEqual(getViewFromPath('/script'), 'script');
    });

    it('maps /privacy and /terms to legal views', () => {
      assert.strictEqual(getViewFromPath('/privacy'), 'privacy');
      assert.strictEqual(getViewFromPath('/terms'), 'terms');
    });

    it('maps unknown routes to 404 view', () => {
      assert.strictEqual(getViewFromPath('/admin'), '404');
      assert.strictEqual(getViewFromPath('/dashboard/secret'), '404');
    });
  });

  describe('Path Generation from View Key', () => {
    it('returns exact corresponding URL paths for all views', () => {
      assert.strictEqual(getPathFromView('landing'), '/');
      assert.strictEqual(getPathFromView('hub'), '/hub');
      assert.strictEqual(getPathFromView('research'), '/research');
      assert.strictEqual(getPathFromView('script'), '/script');
      assert.strictEqual(getPathFromView('privacy'), '/privacy');
      assert.strictEqual(getPathFromView('terms'), '/terms');
      assert.strictEqual(getPathFromView('unknown'), '/');
    });
  });

  describe('Script Presets Integrity', () => {
    const PRESETS = [
      {
        title: 'Virat Kohli 82* vs Pakistan (Melbourne 2022)',
        points: [
          'India 31/4 collapse against Shaheen, Naseem & Haris Rauf',
          'Partnership with Hardik Pandya steadying the ship',
          'The 19th over: 28 needed off 8 balls & that impossible straight six off Rauf',
          'Chaotic 20th over off Nawaz: waist-high no-ball, free hit bye runs, Ashwin calm single',
        ],
      },
      {
        title: 'Ben Stokes 135* at Headingley (Ashes 2019)',
        points: [
          'England 67 all-out in first innings; trauma and booing fans',
          '73 runs needed with only Jack Leach remaining for 10th wicket',
          'Jack Leach cleaning his glasses between overs',
          'Stokes exploding with switch-hits and ramp sixes against Cummins & Lyon',
          'Nathan Lyon missed run-out drama and winning boundary through covers',
        ],
      },
      {
        title: "Carlos Brathwaite 2016 Final: 'Remember the Name'",
        points: [
          '19 runs needed in the final over against Ben Stokes at Eden Gardens',
          'Marlon Samuels standing resolute at the non-striker\'s end',
          'Four consecutive sixes: deep midwicket, long-off, long-on, deep midwicket',
          'Ian Bishop\'s immortal commentary call: \'Carlos Brathwaite! Remember the name!\'',
        ],
      },
      {
        title: 'MS Dhoni: The 2011 World Cup Final Six',
        points: [
          'Sehwag & Sachin early dismissal; silent Wankhede Stadium',
          'Gautam Gambhir\'s fighting 97 under intense Sri Lankan pressure',
          'Dhoni promoting himself ahead of Yuvraj Singh to tackle Muralitharan',
          'The iconic final ball helicopter stroke off Nuwan Kulasekara into the Mumbai night',
        ],
      },
    ];

    it('verifies all 4 curated presets have valid titles and non-empty points', () => {
      assert.strictEqual(PRESETS.length, 4);
      PRESETS.forEach((preset) => {
        assert.ok(preset.title.length > 5);
        assert.ok(preset.points.length >= 3);
        preset.points.forEach((pt) => assert.ok(pt.length > 10));
      });
    });
  });
});
