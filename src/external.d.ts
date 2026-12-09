declare module "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/+esm" {
  export const FilesetResolver: {
    forVisionTasks(path: string): Promise<unknown>;
  };
  export const HandLandmarker: {
    createFromOptions(
      vision: unknown,
      options: {
        baseOptions: { modelAssetPath: string; delegate: "GPU" };
        runningMode: "VIDEO";
        numHands: number;
      },
    ): Promise<{
      detectForVideo(video: HTMLVideoElement, timestamp: number): {
        landmarks?: { x: number; y: number }[][];
      };
    }>;
  };
}
