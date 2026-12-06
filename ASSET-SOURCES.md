## 仓库版的素材范围

本页封面参考知乎黑客松 S3 官方素材，使用 OpenAI 图像生成工具辅助绘制。刘看山形象版权归知乎，封面用于展示本次参赛作品。仓库不含官方角色原图、动画、三视图、赛事视频或计划书。运行 npm run build 时，若对应素材缺失，脚本自动以项目标志填补。画面与赛事版有区别，个人申报和三城交互保留。已获相应授权的参赛者可按清单在本机补齐角色资源，重新构建。图片仍归原权利人所有，源码公开不代表授予第三方素材的使用权。

# Asset sources

## Guangzhou tea table

The photograph-style illustration of two pairs of chopsticks reaching for the last shrimp dumpling was generated for this project. The local asset is public/images/last-dumpling.jpg. Both the canvas preview and exported card use this same file. Morning Table, At Home and Ridge Weekend are fictional brands. Scripted letters are original examples.

The sunlit Guangzhou tea-counter set (public/images/guangzhou-tea-counter.webp) and the three miniature still lifes for the city selector (public/images/scene-*.webp) were generated for this project with OpenAI image generation. The cover layers the original official character animation over the empty set at runtime.

## Liu Kanshan

In the Foshan inquiry, public/images/kanshan/views.jpg is an unmodified copy of 刘看山素材/看山三视图/33f11967cc145627560c3db70c7d3ab8.jpg from the official material archive listed below. SVG masks show the back, side and front views as the character moves around the sofa. The movement, seating diagram and direction indicators were designed for this project.

- Official event: https://hackathon-s3.event.zhihu.com/
- Image used in this project: https://hackathon-s3.event.zhihu.com/assets/liu-kanshan.png
- Local image: public/images/liu-kanshan.png
- Original image size: 403 x 560 pixels. The downloaded PNG is used without image modifications; CSS and Canvas scale it proportionally.
- Official material archive linked from the event: https://zhstatic.zhihu.com/skill/application/beb7-261112/kanshan_material.zip
- Retrieved on 2026-11-12. The event's technical support section provides Liu Kanshan IP resources for participants to use in their entries. The original IP belongs to Zhihu. This project uses it for the Zhihu Hackathon S3 entry; this note does not grant additional rights for other uses.

The cover layout, passport motif, ticket, decorative stamp and interface copy are project-specific design work. The decorative stamp does not certify content or translation quality. Actual passport stamps reflect completed actions.

The stage hints and exported passport use the official portrait. The Guangzhou postage stamp, declaration hall, visitor guide, in-progress reading and passport view use five animations from the same event archive, 打招呼, 电脑, 晃悠, 运球 and 待机. The local WebP files in public/images/kanshan retain the original 320 × 320 frames and timing. The character uses a still frame when motion is reduced. The portrait, animation and tea-table illustrations are served locally.

The paired C symbol and the Chinese and English lettering in src/assets/lockup.svg and src/assets/lockup-reverse.svg were designed for Context Customs. The browser icon in public/favicon.svg uses the symbol alone. The postage stamp, postmark and receipt were also designed for this project.

V4 also places this portrait in the Foshan sample-room viewpoint exercise. The two mirrored sample drawings and movable direction marker were drawn for the project. Source links for the two product conventions and the Zhihu language example are listed in docs/SampleDesk.md. The order, color names, example SKUs, and simulated buyer messages are illustrative.

The accompanying entry video uses original instrumental music and click sounds synthesized for this project. The stories and buyer are fictional. The art book section shows an actual AI response in an anonymous test. Other scripted examples use preset feedback. References: [Zhihu roundtable](https://www.zhihu.com/roundtable/question2) and [Zhihu interview](https://www.zhihu.com/tardis/zm/art/449058912).

## Public repository images

The paper boat illustration at docs/cover.jpg was created for this entry with OpenAI image generation, using the official Liu Kanshan reference images listed above. Zhihu owns the character. Access to the source code grants no rights to reuse the character or the cover. docs/live-reading.jpg is an unaltered excerpt of a project screenshot of two Zhihu AI responses to fictional input on December 6, 2026. The team wrote both English inputs. No customer data was used.
