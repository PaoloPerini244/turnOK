import { theme as antdTheme, type ThemeConfig } from 'antd';

export type ThemeMode = 'light' | 'dark';

/** Verde azulado de turnOK: llega a contraste AA como texto sobre blanco y sobre la barra lateral. */
export const BRAND = '#0f766e';

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable', 'Segoe UI', Inter, Roboto, 'Helvetica Neue', Arial, sans-serif";

/**
 * Tema de turnOK con la estética de Doctainer (estilo Notion y Linear): superficies lisas, barra
 * lateral gris, bordes suaves, header claro de 48 px y menú compacto. Los estilos se cambian acá,
 * con tokens, no con CSS. El modo noche llega en el Hito 9; los colores ya están por modo.
 */
export function buildTheme(mode: ThemeMode): ThemeConfig {
  const dark = mode === 'dark';
  const surface = dark ? '#191919' : '#ffffff';
  const sidebar = dark ? '#202020' : '#f7f7f5';
  const border = dark ? '#2f2f2f' : '#ebebea';
  const hover = dark ? '#2c2c2c' : '#efefed';
  // Contraste AA (4.5:1) sobre la superficie y la barra lateral: los grises de antd no llegan.
  const muted = dark ? '#a3a3a3' : '#6b6a66';

  return {
    algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: BRAND,
      colorInfo: BRAND,
      colorLink: BRAND,
      colorBgLayout: surface,
      colorBgContainer: surface,
      colorBorderSecondary: border,
      colorText: dark ? '#e6e6e4' : '#37352f',
      colorTextSecondary: muted,
      colorTextTertiary: muted,
      colorTextDescription: muted,
      colorError: dark ? '#ff7875' : '#cf1322',
      // Los enlaces dentro de un texto se distinguen sin depender del color.
      linkDecoration: 'underline',
      fontFamily: FONT,
      fontSize: 14,
      borderRadius: 6,
      borderRadiusLG: 8,
      controlHeight: 32,
      wireframe: false,
    },
    components: {
      Layout: {
        siderBg: sidebar,
        lightSiderBg: sidebar,
        headerBg: surface,
        headerColor: dark ? '#e6e6e4' : '#37352f',
        bodyBg: surface,
        headerHeight: 48,
        headerPadding: '0 12px',
      },
      Menu: {
        itemBg: 'transparent',
        itemHeight: 32,
        itemMarginInline: 6,
        itemBorderRadius: 6,
        itemHoverBg: hover,
        itemSelectedBg: hover,
        itemSelectedColor: dark ? '#ffffff' : '#191919',
        activeBarBorderWidth: 0,
      },
      Card: { headerFontSize: 15 },
      // El texto de «sin datos» de las tablas usa el gris de deshabilitado, que no llega a AA.
      Table: { colorTextDisabled: muted, headerBg: sidebar },
      Typography: { titleMarginBottom: 0 },
    },
  };
}
