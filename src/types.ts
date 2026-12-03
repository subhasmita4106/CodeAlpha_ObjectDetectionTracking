/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AppTab = 'monitor' | 'gallery' | 'analytics' | 'settings';

export type StreamId = 'webcam' | 'local' | 'ip_camera';

export interface SystemConfig {
  neuralArchitecture: 'YOLO_v8';
  confidenceThreshold: number;
  developerOverride: boolean;
  activeStreamId: StreamId;
}