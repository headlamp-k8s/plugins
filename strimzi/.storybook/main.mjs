/**
 * Local Storybook config: extends headlamp-plugin config and adds webpack
 * resolve.fallback for 'tty' so the build succeeds (webpack 5 does not
 * polyfill Node core modules).
 */
import base from '@kinvolk/headlamp-plugin/config/.storybook/main.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export default {
  ...base,
  stories: ['../src/**/*.stories.mdx', '../src/**/*.stories.@(js|jsx|ts|tsx)'],
  // Don't serve mockServiceWorker.js – MSW is disabled; avoids SW intercepting fetches.
  staticDirs: [],
  webpackFinal: async config => {
    const c = await base.webpackFinal(config);
    c.resolve.fallback = {
      ...(c.resolve.fallback || {}),
      tty: require.resolve('tty-browserify'),
    };
    // Minifying the page needs html-minifier-terser, which package.json removes.
    c.plugins = c.plugins.map(plugin =>
      plugin?.constructor?.name === 'HtmlWebpackPlugin'
        ? new plugin.constructor({ ...plugin.userOptions, minify: false })
        : plugin
    );
    return c;
  },
};
