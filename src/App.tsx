/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import AudioMerger from './components/AudioMerger';

export default function App() {
  return (
    <div className="min-h-screen py-16 px-4 sm:px-8 lg:px-12 bg-neutral-950">
      <div className="max-w-[1400px] mx-auto">
        <AudioMerger />
      </div>
    </div>
  );
}
