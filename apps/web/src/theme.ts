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
    // Los enlaces dentro de un texto se distinguen sin depender del color.
    linkDecoration: 'underline',
    borderRadius: 8,
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  components: {
    // El texto de «sin datos» de las tablas usa el gris de deshabilitado, que no llega a AA.
    Table: { colorTextDisabled: 'rgba(0, 0, 0, 0.62)' },
    Menu: { itemSelectedColor: '#0a4f4a', itemSelectedBg: '#e3f1ef' },
  },
};
