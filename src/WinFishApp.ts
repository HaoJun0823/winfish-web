// SPDX-License-Identifier: AGPL-3.0-only
import {AppBase, type Renderer} from 'poplib-web';

/**
 * Browser integration entry point; no original game logic is translated yet.
 * WinFishApp.cpp:255 sets the fixed update interval to 28 ms.
 * Board.cpp:5950-5951 sets the board to 640 x 480.
 */
export const WINFISH_WIDTH=640;
export const WINFISH_HEIGHT=480;
export const WINFISH_FRAME_TIME=28;

export class WinFishApp extends AppBase {
  constructor(renderer:Renderer){
    super(renderer);
    this.mFrameTime=WINFISH_FRAME_TIME;
  }
}
