/**
 * 演示数据（只在接口还没做好之前用）：接上 /feed 接口后删除。
 * 视频地址是公开的测试流，只用于开发看效果。
 */
export type FeedItem = {
  id: string;
  seriesId: number;
  episode: number;
  title: Record<string, string>;
  videoUrl: string;
};

const TEST_HLS = 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8';

export const DEMO_FEED: FeedItem[] = Array.from({ length: 12 }, (_, i) => ({
  id: `demo-${i + 1}`,
  seriesId: (i % 4) + 1,
  episode: (i % 3) + 1,
  title: { km: `រឿងសាកល្បង ${i + 1}`, zh: `演示短剧 ${i + 1}`, en: `Demo drama ${i + 1}` },
  videoUrl: TEST_HLS,
}));
