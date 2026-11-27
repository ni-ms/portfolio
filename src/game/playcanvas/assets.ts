import { Asset, type AppBase } from 'playcanvas';
import { sitePath } from '../../routing/sitePath';

export async function loadGameAsset<T extends 'container' | 'texture'>(
  app: AppBase, path: string, type: T, signal?: AbortSignal, data?: Record<string, unknown>,
): Promise<Asset<T>> {
  const url = sitePath(path);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status})`);
  const contents = await response.arrayBuffer();
  signal?.throwIfAborted();
  const asset = new Asset<T>(path, type, { url, contents }, data);
  app.assets.add(asset);
  try {
    await new Promise<void>((resolve, reject) => {
      asset.once('load', resolve);
      asset.once('error', reject);
      app.assets.load(asset);
    });
    signal?.throwIfAborted();
    return asset;
  } catch (error) {
    app.assets.remove(asset);
    asset.unload();
    throw error;
  } finally {
    // The decoded geometry or texture now owns everything the renderer needs.
    if (asset.file && 'contents' in asset.file) delete asset.file.contents;
  }
}
