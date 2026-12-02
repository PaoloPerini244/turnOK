import type { ThemeConfig } from 'antd';

/** Tema de turnOK: los estilos se cambian acá, con tokens, no con CSS. */
export const theme: ThemeConfig = {
  token: {
    colorPrimary: '#0f766e',
    colorInfo: '#0f766e',
    // Contraste AA (4.5:1) sobre blanco: los grises y el rojo por defecto de antd no llegan.
    colorTextTertiary: 'rgba(0, 0, 0, 0.62)',
    colorTextDescription: 'rgba(0, 0, 0, 0.62)',
    colorError: '#cf1322',
    borderRadius: 8,
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
};
