# The CAD sandbox image: the pinned AIO sandbox plus OpenSCAD, SolidCraft, a slicer,
# fonts and the Python mesh and CAD libraries that the cad-modeling skill's cadkit.py
# drives (FORK.md §58). Per-thread container mode uses it by default, and every
# launch builds it with scripts/sandbox_cad_image.sh when this file,
# requirements.txt or the base pin changes (`make sandbox-cad-image` builds now).
#
# BASE_IMAGE must stay the tag scripts/sandbox_toggle.py pins (AIO_SANDBOX_IMAGE);
# backend/tests/test_sandbox_cad_image.py fails when the two drift.
ARG BASE_IMAGE=ghcr.io/agent-infra/sandbox:1.11.0
FROM ${BASE_IMAGE}

# The base image's entrypoint starts as root and drops to its own user, so the
# layer installs as root and leaves USER, ENTRYPOINT and CMD as they are.
USER root

# OpenSCAD renders each body, PrusaSlicer slices the plate and each body with and
# without supports, CalculiX (ccx) solves fea's stress field, and the two font
# families give OpenSCAD's text() something to draw with. gmsh's wheel loads the
# GL and X libraries after ccx even with no display (roadmap item 78).
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      curl openscad prusa-slicer calculix-ccx libglu1-mesa libxcursor1 libxft2 libxinerama1 libgomp1 \
      fonts-dejavu-core fonts-liberation2 git ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# BOSL2, the one OpenSCAD library the cad-modeling skill lets a design include
# (references/bosl2.md, roadmap item 80): gears, threads and rounded edges that
# run on Ubuntu's OpenSCAD 2021.01. Fetched by tag, then held to the commit, so a
# moved tag fails the build instead of changing the library; only the .scad files
# and the BSD-2-Clause LICENSE go into OpenSCAD's built-in library folder.
ARG BOSL2_VERSION=v2.0.791
ARG BOSL2_COMMIT=9d2cf8ed906c611c499a3974f8b26cfe89612f53
RUN git clone --quiet --depth 1 --branch "${BOSL2_VERSION}" https://github.com/BelfrySCAD/BOSL2.git /tmp/bosl2 \
 && test "$(git -C /tmp/bosl2 rev-parse HEAD)" = "${BOSL2_COMMIT}" \
 && mkdir -p /usr/share/openscad/libraries/BOSL2 \
 && cp /tmp/bosl2/*.scad /tmp/bosl2/LICENSE /usr/share/openscad/libraries/BOSL2/ \
 && chmod -R a+rX /usr/share/openscad/libraries \
 && rm -rf /tmp/bosl2

# SolidCraft's command-line program (MIT or Apache-2.0), which builds a design made
# in SolidCraft (references/solidcraft.md, FORK.md §64). The version is the one of
# the editor the Designs page opens (docker-compose.yaml's solidcraft service): a
# newer editor could save a design this program cannot read. Held to its SHA-256;
# x86_64, as cadquery-ocp and gmsh are.
ARG SOLIDCRAFT_VERSION=0.70.0
ARG SOLIDCRAFT_SHA256=673912e367351a49bf4f58559508be53e22372fbb785bbdb9a438c5c567003ff
RUN curl -fsSL --retry 3 -o /tmp/solidcraft.tgz "https://github.com/tangency-labs/solidcraft/releases/download/v${SOLIDCRAFT_VERSION}/solidcraft-cli-${SOLIDCRAFT_VERSION}-linux-x86_64.tar.gz" \
 && echo "${SOLIDCRAFT_SHA256}  /tmp/solidcraft.tgz" | sha256sum -c - \
 && mkdir -p /opt/solidcraft \
 && tar -xzf /tmp/solidcraft.tgz -C /opt/solidcraft --strip-components=1 --no-same-owner \
 && chmod -R a+rX /opt/solidcraft \
 && ln -s /opt/solidcraft/solidcraft-cli /usr/local/bin/solidcraft-cli \
 && rm /tmp/solidcraft.tgz

# Into the image's own Python, so the agent's `python3` has them. Every package
# the image already ships is held at its version by a constraints file, so the
# CAD libraries never move numpy or matplotlib under the image's Jupyter.
COPY requirements.txt /tmp/cad-requirements.txt
RUN python3 -m pip freeze | grep -E '^[A-Za-z0-9_.-]+==' > /tmp/base-constraints.txt \
 && python3 -m pip install --no-cache-dir -c /tmp/base-constraints.txt -r /tmp/cad-requirements.txt \
 && rm /tmp/base-constraints.txt /tmp/cad-requirements.txt

# Fail the build, not the first conversation, when a tool is missing.
RUN openscad --version \
 && printf 'include <BOSL2/std.scad>\ncuboid(10, rounding=1);\n' > /tmp/bosl2-check.scad \
 && openscad -o /tmp/bosl2-check.stl /tmp/bosl2-check.scad \
 && rm /tmp/bosl2-check.scad /tmp/bosl2-check.stl \
 && prusa-slicer --help > /dev/null \
 && command -v ccx > /dev/null \
 && solidcraft-cli --version \
 && python3 -c "import trimesh, manifold3d, shapely, rtree, scipy, networkx, matplotlib, lxml, cadquery, gmsh; print('cad libraries ok')"
