# LXR Docker Build Environment

A self-contained build environment so you don't need to install ARM/AVR toolchains on your host machine.

## What's included

- `Dockerfile` — defines a Ubuntu 22.04 image with all required toolchains:
  - `arm-none-eabi-gcc` for STM32 firmware
  - `avr-gcc` + `avr-libc` for AVR firmware
  - `g++` + `make` for the FirmwareImageBuilder host tool
- `docker-compose.yml` — mounts your project folder into the container so edits you make on your host are immediately visible inside

## First-time setup

Build the image (only needed once, or after changing the Dockerfile):

```
docker compose build
```

## Building firmware

Open an interactive shell inside the container:

```
docker compose run --rm lxr-build
```

Then from the shell prompt inside the container:

```
make firmware
```

Or as a single one-liner without opening a shell:

```
docker compose run --rm lxr-build make firmware
```

The output `FIRMWARE.BIN` will appear in the `firmware image/` folder on your host machine as normal.

## Other useful commands

```
make clean        # remove all build artifacts
make --version    # verify make is available
arm-none-eabi-gcc --version   # verify ARM toolchain
avr-gcc --version             # verify AVR toolchain
```

## Without Compose

The `Dockerfile` is standalone — you can use plain Docker if you prefer:

```
docker build -t lxr-build .
docker run --rm -it -v $(pwd):/build lxr-build          # interactive shell
docker run --rm -v $(pwd):/build lxr-build make firmware # one-shot build
```

Compose is just a convenience wrapper that saves typing those flags each time. Both approaches do the same thing.

## Notes

- `--rm` cleans up the container after it exits — the built image stays cached so startup stays fast
- Your source files live on your host and are never copied into the image, so there's no sync step
- If you add new dependencies, edit the `Dockerfile` and re-run `docker compose build`
