# SPEC-001 design references

User-provided design references for the offline application tracker. These links do not indicate that implementation has been visually verified.

## Stitch project

[Open the supplied Stitch project and selected node](https://stitch.google.com/projects/8062498647880689879?node-id=node_1906230199186976681). Viewing may require the project owner to grant access. The project was not independently inspected through this link.

## Original HTML uploads

- [Application list and inspector](https://uploads.linear.app/84070db9-ffe2-4859-abc6-fb5c7801bda6/969b9b42-b914-4818-abf2-9058e46b1aaa/a46faf72-e71c-4f8d-bdd2-2de3e524fb52)
- [Create/edit application form](https://uploads.linear.app/84070db9-ffe2-4859-abc6-fb5c7801bda6/01ada3f5-3544-4895-9268-eb2c1b0d53b6/b0c6cb9a-3bb9-4b27-a45c-1a082b330f93)
- [Required states](https://uploads.linear.app/84070db9-ffe2-4859-abc6-fb5c7801bda6/4dab4459-190c-4680-93d9-2681944db701/d8131fd4-dfbd-4566-abdd-d7235f9c742a)

The HTML originals are linked, not copied into this repository. No PNG exports are included yet. Uploaded assets may require Linear access. To make these references self-contained, download the originals as applications.html, application-form.html, and required-states.html into this folder and add approved PNG screenshots alongside them. Do not fabricate missing exports.

## Implementation guidance

- [SPEC-001](../../../docs/specs/001-track-application.md) defines behavior and scope.
- [Shared design system](../../DESIGN.md) defines visual rules across specs.
- Follow the [security contract](../../../docs/security.md).
- Resolve conflicts explicitly. Required languages means languages required by the position and allows multiple selections.
- Preserve the HTML exports as references; do not execute remote CDN scripts or assume prototype storage is production persistence. Bundle UI assets locally when implementing.

Application source code is unchanged by adding these references.
