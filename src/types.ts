/**
 * 默认匹配 Ant Design 的弹窗内容盒。
 *
 * 换别的 UI 库时改这个选择器即可，但它必须满足两个条件，否则装饰会被裁掉：
 * 目标元素是 `position: relative`（或其他非 static），且没有 `overflow: hidden`
 * —— 装饰要靠负的 top/left 探到弹窗上沿之外。
 *
 * 几个常见库的参考值：
 * - Ant Design: `.ant-modal-content`
 * - Material UI: `.MuiDialog-paper`
 * - Element Plus: `.el-dialog`
 * - 自家组件: 给弹窗加个 class，比如 `.my-modal`
 */
export const DEFAULT_MODAL_SELECTOR = '.ant-modal-content';

export interface ModalDecorProps {
  /** 要装饰的弹窗元素选择器，默认 {@link DEFAULT_MODAL_SELECTOR} */
  selector?: string;
}

/**
 * 春节的胡同不会画到侧边栏上，默认按 Ant Design 的侧边栏来认。
 *
 * 这不只是美观问题：灯笼要「全部点亮」才放烟花，而挂在侧边栏背后的灯笼看不见也点不着，
 * 算进去的话永远凑不齐。找不到匹配的元素就当没有侧边栏，胡同铺满整屏 ——
 * 页面本来就没有侧边栏时这正是想要的结果。
 */
export const DEFAULT_SIDER_SELECTOR = '.ant-layout-sider';
