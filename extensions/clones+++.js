// Name: Clones Plus Plus Plus
// ID: clonesPlusPlusPlus
// Description: An even BIGGER expansion of Scratch's clone features.
// Originaly by: LilyMakesThings <https://scratch.mit.edu/users/LilyMakesThings/>
// Modified by this guy: <https://scratch.mit.edu/users/The_Survivalist_/>
// License: MIT AND LGPL-3.0

(function (Scratch) {
  "use strict";

  if (!Scratch.extensions.unsandboxed) {
    throw new Error("Clones extension must run unsandboxed!");
  }
  
  const arrowURI =
    "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNS44OTMiIGhlaWdodD0iMTUuODkzIiB2aWV3Qm94PSIwIDAgMTUuODkzIDE1Ljg5MyI+PHBhdGggZD0iTTkuMDIxIDEyLjI5NHYtMi4xMDdsLTYuODM5LS45MDVDMS4zOTggOS4xODQuODQ2IDguNDg2Ljk2MiA3LjcyN2MuMDktLjYxMi42MDMtMS4wOSAxLjIyLTEuMTY0bDYuODM5LS45MDVWMy42YzAtLjU4Ni43MzItLjg2OSAxLjE1Ni0uNDY0bDQuNTc2IDQuMzQ1YS42NDMuNjQzIDAgMCAxIDAgLjkxOGwtNC41NzYgNC4zNmMtLjQyNC40MDQtMS4xNTYuMTEtMS4xNTYtLjQ2NSIgZmlsbD0ibm9uZSIgc3Ryb2tlLW9wYWNpdHk9Ii4xNSIgc3Ryb2tlPSIjMDAwIiBzdHJva2Utd2lkdGg9IjEuNzUiLz48cGF0aCBkPSJNOS4wMjEgMTIuMjk0di0yLjEwN2wtNi44MzktLjkwNUMxLjM5OCA5LjE4NC44NDYgOC40ODYuOTYyIDcuNzI3Yy4wOS0uNjEyLjYwMy0xLjA5IDEuMjItMS4xNjRsNi44MzktLjkwNVYzLjZjMC0uNTg2LjczMi0uODY5IDEuMTU2LS40NjRsNC41NzYgNC4zNDVhLjY0My42NDMgMCAwIDEgMCAuOTE4bC00LjU3NiA0LjM2Yy0uNDI0LjQwNC0xLjE1Ni4xMS0xLjE1Ni0uNDY1IiBmaWxsPSIjZmZmIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiLz48cGF0aCBkPSJNMCAxNS44OTJWMGgxNS44OTJ2MTUuODkyeiIgZmlsbD0ibm9uZSIvPjwvc3ZnPg==";

  const runtime = Scratch.vm.runtime;
  const Cast = Scratch.Cast;

  const genRegenReporter = (opcode, text) => ({
    opcode,
    text,
    blockType: Scratch.BlockType.REPORTER,
    hideFromPalette: true,
    canDragDuplicate: true,
    color1: "#748bee",
    color2: "#6178d1",
    color3: "#4d63b4",
  });

  const genXML = (blockJSON) => {
    let xml = `<block type="clonesPlusPlusPlus_${blockJSON.opcode}">`;
    for (const [name, arg] of Object.entries(blockJSON.arguments)) {
      if (name === "IMG") continue;
      if (arg.fillIn) {
        xml += `<value name="${name}"><shadow type="clonesPlusPlusPlus_${arg.fillIn}"></shadow></value>`;
      } else if (arg.type === Scratch.ArgumentType.BOOLEAN) {
        xml += `<value name="${name}"><shadow type="logic_boolean"><field name="BOOL">FALSE</field></shadow></value>`;
      } else {
        xml += `<value name="${name}"><shadow type="text"><field name="TEXT">${
          arg.defaultValue ?? ""
        }</field></shadow></value>`;
      }
    }
    xml += "</block>";
    return [blockJSON, { blockType: Scratch.BlockType.XML, xml }];
  };

  if (Scratch.gui) {
    Scratch.gui.getBlockly().then((SB) => {
      if (!Scratch.extensions.isPenguinMod) {
        const regenerated = [
          "clonesPlusPlusPlus_cloneRuleDistance",
          "clonesPlusPlusPlus_cloneRuleXPosition",
          "clonesPlusPlusPlus_cloneRuleYPosition",
        ];
        const original = SB.scratchBlocksUtils.isShadowArgumentReporter;
        SB.scratchBlocksUtils.isShadowArgumentReporter = function (block) {
          if (original(block)) return true;
          return block.isShadow() && regenerated.includes(block.type);
        };
      }
    });
  }

  function getCloneRuleCompiler() {
    const vm = Scratch.vm;
    if (vm.exports.i_will_not_ask_for_help_when_these_break) {
      return vm.exports.i_will_not_ask_for_help_when_these_break();
    }
    if (
      vm.exports.JSGenerator &&
      vm.exports.IRGenerator &&
      vm.exports.IRGenerator.exports
    ) {
      return Object.assign({}, vm.exports, {
        ScriptTreeGenerator: vm.exports.IRGenerator.exports.ScriptTreeGenerator,
      });
    }
    return null;
  }

  const cloneRuleCompiler = getCloneRuleCompiler();
  if (cloneRuleCompiler) {
    const { JSGenerator, ScriptTreeGenerator } = cloneRuleCompiler;
    const exp = JSGenerator.exports
      ? JSGenerator.exports
      : JSGenerator.unstable_exports;
    const UTIL = "cloneRuleCompilerHelpers";
    let irContext;
    const createIR = (block, type, inputs) => {
      const result = { kind: "CloneRule." + type };
      for (let i = 0; i < inputs.length; i += 2) {
        result[inputs[i]] = irContext.descendInputOfBlock(block, inputs[i + 1]);
      }
      return result;
    };
    let currentCompiler = cloneRuleCompiler;
    if (Scratch.vm.exports.these_broke_before_and_will_break_again) {
      currentCompiler =
        Scratch.vm.exports.these_broke_before_and_will_break_again();
    }
    if (!runtime.cloneRuleCompilerHelpers) {
      const originalFactory =
        currentCompiler.JSGenerator.prototype.createScriptFactory;
      currentCompiler.JSGenerator.prototype.createScriptFactory = function (
        ...args
      ) {
        this.source =
          "const " +
          UTIL +
          " = runtime.cloneRuleCompilerHelpers;\n" +
          this.source;
        return originalFactory.call(this, ...args);
      };
    }
    const originalIRInput = ScriptTreeGenerator.prototype.descendInput;
    ScriptTreeGenerator.prototype.descendInput = function (block) {
      irContext = this;
      switch (block.opcode) {
        case "clonesPlusPlusPlus_cloneRuleDistance":
          return { kind: "CloneRule.distance" };
        case "clonesPlusPlusPlus_cloneRuleXPosition":
          return { kind: "CloneRule.xPosition" };
        case "clonesPlusPlusPlus_cloneRuleYPosition":
          return { kind: "CloneRule.yPosition" };
        case "clonesPlusPlusPlus_arrayCloneValuesWithRule": {
          const spriteField =
            block.fields && block.fields.INPUTB
              ? block.fields.INPUTB.value
              : "";
          return {
            kind: "CloneRule.filter",
            varName: irContext.descendInputOfBlock(block, "INPUTA"),
            spriteName: { kind: "CloneRule.spriteField", value: spriteField },
            rule: irContext.descendInputOfBlock(block, "RULE"),
          };
        }
        default:
          return originalIRInput.call(this, block);
      }
    };
    const originalJSInput = JSGenerator.prototype.descendInput;
    JSGenerator.prototype.descendInput = function (node) {
      switch (node.kind) {
        case "CloneRule.distance":
          return new exp.TypedInput(
            `(typeof customDist === "undefined" ? ${UTIL}.getDistance() : customDist)`,
            exp.TYPE_UNKNOWN
          );
        case "CloneRule.xPosition":
          return new exp.TypedInput(
            `(typeof customX === "undefined" ? ${UTIL}.getX() : customX)`,
            exp.TYPE_UNKNOWN
          );
        case "CloneRule.yPosition":
          return new exp.TypedInput(
            `(typeof customY === "undefined" ? ${UTIL}.getY() : customY)`,
            exp.TYPE_UNKNOWN
          );
        case "CloneRule.spriteField":
          return new exp.TypedInput(
            JSON.stringify(node.value == null ? "" : String(node.value)),
            exp.TYPE_STRING
          );
        case "CloneRule.filter": {
          const varName = this.descendInput(node.varName).asString();
          const spriteName =
            node.spriteName && node.spriteName.kind === "CloneRule.spriteField"
              ? JSON.stringify(
                  node.spriteName.value == null
                    ? ""
                    : String(node.spriteName.value)
                )
              : this.descendInput(node.spriteName).asString();
          const safeBool = this.descendInput(node.rule).asBoolean();
          return new exp.TypedInput(
            `(function() {
                        function* generator() {
                            const runner = ${UTIL}.getRunner();
                            const clones = ${UTIL}.getClones(${spriteName});
                            const result = [];
                            let customDist = 0;
                            let customX = 0;
                            let customY = 0;
                            for (const clone of clones) {
                                customX = clone.x;
                                customY = clone.y;
                                customDist = Math.hypot(clone.x - runner.x, clone.y - runner.y);
                                ${UTIL}.setContext(customDist, customX, customY, clone);
                                if (${safeBool}) {
                                    const v = ${UTIL}.getVarValue(clone, ${varName});
                                    if (v !== undefined) result.push(v);
                                }
                            }
                            ${UTIL}.clearContext();
                            yield result;
                        }
                        return JSON.stringify([...generator()][0]);
                    })()`,
            exp.TYPE_UNKNOWN
          );
        }
        default:
          return originalJSInput.call(this, node);
      }
    };
  }
  
  const getThingOfTarget = (target, thing) => {
    if (!target) {
      return "";
    }
    if (thing === "x position") {
      return target.x;
    }
    if (thing === "y position") {
      return target.y;
    }
    if (thing === "direction") {
      return target.direction;
    }
    if (thing === "costume num") {
      return target.currentCostume + 1;
    }
    if (thing === "costume name") {
      return target.getCostumes()[target.currentCostume].name;
    }
    if (thing === "size") {
      return target.size;
    }
    if (thing === "volume") {
      return target.volume;
    }
    if (
      thing === "color" ||
      thing === "fisheye" ||
      thing === "whirl" ||
      thing === "pixelate" ||
      thing === "mosaic" ||
      thing === "brightness" ||
      thing === "ghost"
    ) {
      return target.effects[thing] || 0;
    }
    return "";
  };

  class clonesPlusPlusPlus {
    getInfo() {
      return {
        id: "clonesPlusPlusPlus",
        name: Scratch.translate("Clones"),
        color1: "#ffab19",
        color2: "#ec9c13",
        color3: "#cf8b17",
        externalCommunication: false,
        blocks: [
          {
            opcode: "whenCloneStartsWithVar",
            blockType: Scratch.BlockType.HAT,
            text: Scratch.translate(
              "when I start as a clone with [INPUTA] set to [INPUTB]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            isEdgeActivated: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "whenCloneStartsAndCondition",
            blockType: Scratch.BlockType.HAT,
            text: Scratch.translate(
              "when I start as a clone and [INPUTA]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            isEdgeActivated: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.BOOLEAN,
              },
            },
            extensions: ["colours_control"],
          },
          
          "---",
          
          {
            opcode: "touchingCloneWithVar",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate(
              "touching clone with [INPUTA] set to [INPUTB]?"
            ),
            filter: [Scratch.TargetType.SPRITE],
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "cloneWithVarShowing",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate(
              "is clone with [INPUTA] set to [INPUTB] showing?"
            ),
            filter: [Scratch.TargetType.SPRITE],
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "cloneWithVarExists",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate(
              "clone with [INPUTA] set to [INPUTB] exists?"
            ),
            filter: [Scratch.TargetType.SPRITE],
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "featureOfCloneWithVar",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate(
              "[INPUTA] of clone with [INPUTB] set to [INPUTC]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "thingOfMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "varOfCloneWithVar",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate(
              "[INPUTA] of clone with [INPUTB] set to [INPUTC]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "0",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "setVarForClonesWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "set [INPUTA] to [INPUTB] for clones with [INPUTC] set to [INPUTD]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "0",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "changeVarForClonesWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "change [INPUTA] by [INPUTD] for clones with [INPUTB] set to [INPUTC]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "0",
              },
              INPUTD: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "switchCostumeForClonesWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "switch costumes for clones with [INPUTB] set to [INPUTC] to [INPUTA]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "costume1",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },

          "---",

          {
            opcode: "touchingCloneFromSpriteWithVar",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate(
              "touching clone from [INPUTA] with [INPUTB] set to [INPUTC]?"
            ),
            filter: [Scratch.TargetType.SPRITE],
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "cloneFromSpriteWithVarShowing",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate(
              "clone from [INPUTA] with [INPUTB] set to [INPUTC] showing?"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "cloneFromSpriteWithVarExists",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate(
              "clone from [INPUTA] with [INPUTB] set to [INPUTC] exists?"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "featureOfCloneFromSpriteWithVar",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate(
              "[INPUTA] of clone from [INPUTB] with [INPUTC] set to [INPUTD]"
            ),
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "thingOfMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "varOfCloneFromSpriteWithVar",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate(
              "[INPUTA] of clone from [INPUTB] with [INPUTC] set to [INPUTD]"
            ),
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my second variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "0",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "setVarForClonesFromSpriteWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "set [INPUTA] to [INPUTE] for clones in [INPUTB] with [INPUTC] set to [INPUTD]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my second variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "0",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "changeVarForClonesFromSpriteWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "change [INPUTA] by [INPUTE] for clones in [INPUTB] that have [INPUTC] set to [INPUTD]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my second variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "0",
              },
              INPUTE: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "switchCostumeForClonesFromSpriteWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "switch costumes for clones in [INPUTD] with [INPUTB] set to [INPUTC] to [INPUTA]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "costume1",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
            },
            extensions: ["colours_control"],
          },

          "---",

          {
            opcode: "isClone",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate("clone?"),
            filter: [Scratch.TargetType.SPRITE],
            disableMonitor: true,
            extensions: ["colours_control"],
          },
          {
            opcode: "cloneCount",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate("total clone count"),
            extensions: ["colours_control"],
          },
          {
            opcode: "spriteCloneCount",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate("amount of clones in [INPUTA]"),
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteReporterMenu",
              },
            },
            extensions: ["colours_control"],
          },

          "---",

          {
            opcode: "deleteAllClonesFromSprite",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate("delete all clones in [INPUTA]"),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteReporterMenu",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "deleteClonesWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "delete clones with [INPUTA] set to [INPUTB]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "deleteClonesFromSpriteWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "delete clones in [INPUTA] with [INPUTB] set to [INPUTC]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteReporterMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "deleteThisCloneAndOtherClonesWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "delete this clone and other clones with [INPUTA] set to [INPUTB]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            isTerminal: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "variablesMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },
          {
            opcode: "deleteThisCloneAndOtherClonesFromSpriteWithVar",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "delete this clone and clones in [INPUTA] with [INPUTB] set to [INPUTC]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            isTerminal: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteReporterMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            extensions: ["colours_control"],
          },

          "---",

          {
            opcode: "listAsArray",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate("[INPUTA] as an array"),
            disableMonitor: true,
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "listMenu",
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayAddItem",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate("add [INPUTB] to [INPUTA]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["a","b","c"]',
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "d",
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayDeleteItem",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate("delete item [INPUTA] of [INPUTB]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["a","b","c","d"]',
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayInsertItem",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate("insert [INPUTA] at [INPUTB] in [INPUTC]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "a",
              },
              INPUTB: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["b","c","d"]',
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayReplaceItem",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate(
              "replace item [INPUTA] of [INPUTB] with [INPUTC]"
            ),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["e","b","c","d"]',
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "a",
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },

          "---",

          {
            opcode: "arrayGetItem",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate("item [INPUTA] of [INPUTB]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["a","b","c","d"]',
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayItemNumberOf",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate("item # of [INPUTA] in [INPUTB]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "a",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["a","b","c","d"]',
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arraySum",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate("sum of [INPUTA]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: "[1,2,3,4]",
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayLength",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate("length of [INPUTA]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["a","b","c","d"]',
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayContains",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate("array [INPUTA] contains [INPUTB]?"),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["a","b","c","d"]',
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "a",
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },

          "---",

          {
            opcode: "arrayClamp",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate("[INPUTA] clamped from [INPUTB] to [INPUTC]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: "[1,2,3,4]",
              },
              INPUTB: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 2,
              },
              INPUTC: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 3,
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayChange",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate("[INPUTA] with every value [INPUTB][INPUTC]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: "[1,2,3,4]",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "operations",
              },
              INPUTC: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayIntersection",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate("intersect [INPUTA] and [INPUTB]"),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["e","r","g","h","a","b"]',
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["d","b","c","g","f","r"]',
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },

          "---",

          {
            opcode: "getTouchingClonesValuesArray",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate(
              "[INPUTA] from touching clones of [INPUTB]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            disableMonitor: true,
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayVarOfCloneWithVar",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate(
              "[INPUTD] from clones in [INPUTA] with [INPUTB] set to [INPUTC]"
            ),
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my second variable",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "0",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          genRegenReporter("cloneRuleDistance", Scratch.translate("distance")),
          genRegenReporter("cloneRuleXPosition", Scratch.translate("x position")),
          genRegenReporter("cloneRuleYPosition", Scratch.translate("y position")),
          ...genXML({
            opcode: "arrayCloneValuesWithRule",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate(
              "[INPUTA] from clones in [INPUTB] with rule [DISTANCE] [XPOS] [YPOS] [IMG] [RULE]"
            ),
            filter: [Scratch.TargetType.SPRITE],
            hideFromPalette: true,
            allowDropAnywhere: true,
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              DISTANCE: { fillIn: "cloneRuleDistance" },
              XPOS: { fillIn: "cloneRuleXPosition" },
              YPOS: { fillIn: "cloneRuleYPosition" },
              IMG: { type: Scratch.ArgumentType.IMAGE, dataURI: arrowURI },
              RULE: { type: Scratch.ArgumentType.BOOLEAN, defaultValue: false },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          }),
          {
            opcode: "cloneListAsArray",
            blockType: Scratch.BlockType.REPORTER,
            blockShape: Scratch.BlockShape.SQUARE,
            text: Scratch.translate(
              "[INPUTA] from clone in [INPUTB] with [INPUTC] set to [INPUTD]"
            ),
            allowDropAnywhere: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },
          {
            opcode: "arrayAsList",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate("set [INPUTA] to [INPUTB]"),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                menu: "listMenu",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["a","b","c","d"]',
              },
            },
            color1: "#748bee",
            color2: "#6178d1",
            color3: "#4d63b4",
          },

          "---",

          {
            opcode: "cloneList",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate(
              "[INPUTA] from clone in [INPUTB] with [INPUTC] set to [INPUTD]"
            ),
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListAddItem",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "add [INPUTA] to [INPUTB] for clones in [INPUTE] with [INPUTC] set to [INPUTD]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "thing",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListDeleteItem",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "delete [INPUTA] of [INPUTB] for clones in [INPUTC] with [INPUTD] set to [INPUTE]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListDeleteAll",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "delete all of [INPUTA] for clones in [INPUTB] with [INPUTC] set to [INPUTD]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListToArray",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "set [INPUTA] for clones in [INPUTB] with [INPUTC] set to [INPUTD] to [INPUTE]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                shape: Scratch.BlockShape.SQUARE,
                defaultValue: '["a","b","c","d"]',
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListInsertItem",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "insert [INPUTA] at [INPUTB] of [INPUTC] for clones in [INPUTD] with [INPUTE] set to [INPUTF]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "thing",
              },
              INPUTB: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTF: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListReplaceItem",
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate(
              "replace item [INPUTA] of [INPUTB] for clones in [INPUTE] with [INPUTC] set to [INPUTD] with [INPUTF]"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTF: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "thing",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },

          "---",

          {
            opcode: "cloneListItem",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate(
              "item [INPUTA] of [INPUTB] from clone in [INPUTE] with [INPUTC] set to [INPUTD]"
            ),
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.NUMBER,
                defaultValue: 1,
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListItemNumberOf",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate(
              "item # of [INPUTA] in [INPUTB] from clone in [INPUTC] with [INPUTD] set to [INPUTE]"
            ),
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "thing",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListLength",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate(
              "length of [INPUTA] from clone in [INPUTD] with [INPUTB] set to [INPUTC]"
            ),
            disableMonitor: true,
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
          {
            opcode: "cloneListContains",
            blockType: Scratch.BlockType.BOOLEAN,
            text: Scratch.translate(
              "[INPUTA] contains [INPUTB] from clone in [INPUTC] with [INPUTD] set to [INPUTE]?"
            ),
            arguments: {
              INPUTA: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my list",
              },
              INPUTB: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "thing",
              },
              INPUTC: {
                type: Scratch.ArgumentType.STRING,
                menu: "spriteMenu",
              },
              INPUTD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "my variable",
              },
              INPUTE: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "1",
              },
            },
            color1: "#ff661a",
            color2: "#f2590d",
            color3: "#e64d00",
          },
        ],
        menus: {
          spriteMenu: {
            acceptReporters: false,
            items: "getSprites",
          },
          spriteReporterMenu: {
            acceptReporters: true,
            items: "getSprites",
          },
          variablesMenu: {
            acceptReporters: false,
            items: "getVariables",
          },
          listMenu: {
            acceptReporters: false,
            items: "getLists",
          },
          comparisonMenu: {
            acceptReporters: false,
            items: [">", "≥", "<", "≤", "=", "≠"],
          },
          operations: {
            acceptReporters: false,
            items: [
              { text: Scratch.translate("+"), value: "+" },
              { text: Scratch.translate("-"), value: "-" },
              { text: Scratch.translate("*"), value: "*" },
              { text: Scratch.translate("/"), value: "/" },
              { text: Scratch.translate("^"), value: "^" },
            ],
          },
          positionComparisonMenu: {
            acceptReporters: false,
            items: ["distance", "x position", "y position"],
          },
          thingOfMenu: {
            acceptReporters: false,
            items: [
              {
                text: Scratch.translate("x position"),
                value: "x position",
              },
              {
                text: Scratch.translate("y position"),
                value: "y position",
              },
              {
                text: Scratch.translate("direction"),
                value: "direction",
              },
              {
                text: Scratch.translate("costume #"),
                value: "costume num",
              },
              {
                text: Scratch.translate("costume name"),
                value: "costume name",
              },
              {
                text: Scratch.translate("size"),
                value: "size",
              },
              {
                text: Scratch.translate("volume"),
                value: "volume",
              },
              {
                text: Scratch.translate("color effect"),
                value: "color",
              },
              {
                text: Scratch.translate("fisheye effect"),
                value: "fisheye",
              },
              {
                text: Scratch.translate("whirl effect"),
                value: "whirl",
              },
              {
                text: Scratch.translate("pixelate effect"),
                value: "pixelate",
              },
              {
                text: Scratch.translate("mosaic effect"),
                value: "mosaic",
              },
              {
                text: Scratch.translate("brightness effect"),
                value: "brightness",
              },
              {
                text: Scratch.translate("ghost effect"),
                value: "ghost",
              },
            ],
          },
        },
      };
    }

    whenCloneStartsWithVar(args, util) {
      const clone = util.target;
      return (
        !clone.isOriginal &&
        this.matchesCloneVariable(clone, args.INPUTA, args.INPUTB)
      );
    }
    
    whenCloneStartsAndCondition(args, util) {
      const clone = util && util.target;
      if (!clone || clone.isOriginal) {
        return false;
      }
      if (clone._onlyDoThisOnce) {
        return false;
      }
      clone._onlyDoThisOnce = true;
        return Cast.toBoolean(args.INPUTA);
    }
    
    touchingCloneWithVar(args, util) {
      const candidates = util.target.sprite.clones
        .filter(
          (clone) =>
            !clone.isOriginal &&
            this.matchesCloneVariable(clone, args.INPUTA, args.INPUTB)
        )
        .map((clone) => clone.drawableID)
        .filter((id) => id != null && id !== util.target.drawableID);
      return (
        candidates.length > 0 &&
        runtime.renderer.isTouchingDrawables(util.target.drawableID, candidates)
      );
    }

    cloneWithVarShowing(args, util) {
      const clone = this.getFirstMatchingClone(
        util.target.sprite.clones,
        args.INPUTA,
        args.INPUTB
      );
      return this.isCloneShowing(clone);
    }

    cloneWithVarExists(args, util) {
      return Boolean(
        this.getFirstMatchingClone(
          util.target.sprite.clones,
          args.INPUTA,
          args.INPUTB
        )
      );
    }

    featureOfCloneWithVar(args, util) {
      const clone = this.getFirstMatchingClone(
        util.target.sprite.clones,
        args.INPUTB,
        args.INPUTC
      );
      return getThingOfTarget(clone, args.INPUTA);
    }

    varOfCloneWithVar(args, util) {
      const clone = this.getFirstMatchingClone(
        util.target.sprite.clones,
        args.INPUTB,
        args.INPUTC
      );
      if (!clone) return "";
      const variable = this.lookupVariable(clone, args.INPUTA, "");
      return variable ? variable.value : "";
    }

    setVarForClonesWithVar(args, util) {
      const clones = util.target.sprite.clones;
      for (let i = 0; i < clones.length; i++) {
        const clone = clones[i];
        if (
          clone.isOriginal ||
          !this.matchesCloneVariable(clone, args.INPUTC, args.INPUTD)
        ) {
          continue;
        }
        const variable = this.lookupVariable(clone, args.INPUTA, "");
        if (variable) {
          variable.value = args.INPUTB;
        }
      }
    }

    changeVarForClonesWithVar(args, util) {
      const amount = Cast.toNumber(args.INPUTD);
      const clones = util.target.sprite.clones;
      for (let i = 0; i < clones.length; i++) {
        const clone = clones[i];
        if (
          clone.isOriginal ||
          !this.matchesCloneVariable(clone, args.INPUTB, args.INPUTC)
        ) {
          continue;
        }
        const variable = this.lookupVariable(clone, args.INPUTA, "");
        if (variable) {
          variable.value = Cast.toNumber(variable.value) + amount;
        }
      }
    }

    switchCostumeForClonesWithVar(args, util) {
      const clones = util.target.sprite.clones;
      for (let i = 0; i < clones.length; i++) {
        const clone = clones[i];
        if (
          clone.isOriginal ||
          !this.matchesCloneVariable(clone, args.INPUTB, args.INPUTC)
        ) {
          continue;
        }
        this.setCloneCostume(clone, args.INPUTA);
      }
    }

    touchingCloneFromSpriteWithVar(args, util) {
      const clone = this.getCloneByVariableValue(
        args.INPUTA,
        args.INPUTB,
        args.INPUTC
      );
      return clone ? util.target.isTouchingObject(clone.drawableID) : false;
    }

    cloneFromSpriteWithVarShowing(args) {
      return this.isCloneShowing(
        this.getCloneByVariableValue(args.INPUTA, args.INPUTB, args.INPUTC)
      );
    }

    cloneFromSpriteWithVarExists(args) {
      return Boolean(
        this.getCloneByVariableValue(args.INPUTA, args.INPUTB, args.INPUTC)
      );
    }

    featureOfCloneFromSpriteWithVar(args) {
      const clone = this.getCloneByVariableValue(
        args.INPUTB,
        args.INPUTC,
        args.INPUTD
      );
      return getThingOfTarget(clone, args.INPUTA);
    }

    varOfCloneFromSpriteWithVar(args) {
      const clone = this.getCloneByVariableValue(
        args.INPUTB,
        args.INPUTC,
        args.INPUTD
      );
      if (!clone) return "";
      const variable = this.lookupVariable(clone, args.INPUTA, "");
      return variable ? variable.value : "";
    }

    setVarForClonesFromSpriteWithVar(args) {
      const matches = this.matchingSpriteClones(
        args.INPUTB,
        args.INPUTC,
        args.INPUTD
      );
      for (const clone of matches) {
        const variable = this.lookupVariable(clone, args.INPUTA, "");
        if (variable) {
          variable.value = args.INPUTE;
        }
      }
    }

    changeVarForClonesFromSpriteWithVar(args) {
      const amount = Cast.toNumber(args.INPUTE);
      const matches = this.matchingSpriteClones(
        args.INPUTB,
        args.INPUTC,
        args.INPUTD
      );
      for (const clone of matches) {
        const variable = this.lookupVariable(clone, args.INPUTA, "");
        if (variable) {
          variable.value = Cast.toNumber(variable.value) + amount;
        }
      }
    }

    switchCostumeForClonesFromSpriteWithVar(args) {
      const matches = this.matchingSpriteClones(
        args.INPUTD,
        args.INPUTB,
        args.INPUTC
      );
      for (const clone of matches) {
        this.setCloneCostume(clone, args.INPUTA);
      }
    }

    isClone(args, util) {
      return !util.target.isOriginal;
    }

    cloneCount() {
      return runtime._cloneCounter;
    }

    spriteCloneCount(args) {
      const target = runtime.getSpriteTargetByName(Cast.toString(args.INPUTA));
      return target ? target.sprite.clones.length - 1 : 0;
    }

    deleteAllClonesFromSprite(args) {
      const target = runtime.getSpriteTargetByName(Cast.toString(args.INPUTA));
      if (!target) {
        return;
      }
      const clones = target.sprite.clones;
      for (let i = clones.length - 1; i > 0; i--) {
        runtime.disposeTarget(clones[i]);
      }
    }

    deleteClonesWithVar(args, util) {
      const clones = util.target.sprite.clones;
      for (let i = clones.length - 1; i >= 0; i--) {
        const clone = clones[i];
        if (
          clone.isOriginal ||
          !this.matchesCloneVariable(clone, args.INPUTA, args.INPUTB)
        ) {
          continue;
        }
        runtime.disposeTarget(clone);
      }
    }

    deleteClonesFromSpriteWithVar(args) {
      const matches = this.matchingSpriteClones(
        args.INPUTA,
        args.INPUTB,
        args.INPUTC
      );
      for (const clone of matches.reverse()) {
        runtime.disposeTarget(clone);
      }
    }

    deleteThisCloneAndOtherClonesWithVar(args, util) {
      this.deleteClonesWithVar(args, util);
      if (!util.target.isOriginal && runtime.targets.includes(util.target)) {
        runtime.disposeTarget(util.target);
      }
    }

    deleteThisCloneAndOtherClonesFromSpriteWithVar(args, util) {
      this.deleteClonesFromSpriteWithVar(args);
      if (!util.target.isOriginal && runtime.targets.includes(util.target)) {
        runtime.disposeTarget(util.target);
      }
    }

    listAsArray(args, util) {
      const listName = Cast.toString(args.INPUTA);
      const target = util && util.target;
      const stage = runtime.getTargetForStage();
      const listVariable =
        this.lookupVariable(target, listName, "list") ||
        (target !== stage
          ? this.lookupVariable(stage, listName, "list")
          : null);
      if (!listVariable || !Array.isArray(listVariable.value)) {
        return "[]";
      }
      const array = listVariable.value.map((item) => {
        if (typeof item === "string") {
          const trimmed = item.trim();
          if (trimmed !== "" && Number.isFinite(Number(trimmed))) {
            return Number(trimmed);
          }
        }
        return item;
      });
      return JSON.stringify(array);
    }

    arrayAddItem(args) {
      const array = this.parseArray(args.INPUTA);
      const text = Cast.toString(args.INPUTB);
      let item;
      try {
        item = JSON.parse(text);
      } catch {
        item = text;
      }
      array.push(item);
      return JSON.stringify(array);
    }

    arrayDeleteItem(args) {
      const array = this.parseArray(args.INPUTB);
      const index = Math.floor(Cast.toNumber(args.INPUTA)) - 1;
      if (index >= 0 && index < array.length) {
        array.splice(index, 1);
      }
      return JSON.stringify(array);
    }

    arrayInsertItem(args) {
      const array = this.parseArray(args.INPUTC);
      const index = Math.max(0, Math.floor(Cast.toNumber(args.INPUTB)) - 1);
      const text = Cast.toString(args.INPUTA);
      let item;
      try {
        item = JSON.parse(text);
      } catch {
        item = text;
      }
      array.splice(Math.min(index, array.length), 0, item);
      return JSON.stringify(array);
    }

    arrayReplaceItem(args) {
      const array = this.parseArray(args.INPUTB);
      const index = Math.floor(Cast.toNumber(args.INPUTA)) - 1;
      if (index >= 0 && index < array.length) {
        const text = Cast.toString(args.INPUTC);
        let item;
        try {
          item = JSON.parse(text);
        } catch {
          item = text;
        }
        array[index] = item;
      }
      return JSON.stringify(array);
    }

    arrayGetItem(args) {
      const array = this.parseArray(args.INPUTB);
      const index = Math.floor(Cast.toNumber(args.INPUTA)) - 1;
      return index >= 0 && index < array.length ? array[index] : "";
    }

    arrayItemNumberOf(args) {
      const array = this.parseArray(args.INPUTB);
      const search = Cast.toString(args.INPUTA);
      const index = array.findIndex((val) => Cast.compare(val, search) === 0);
      return index < 0 ? 0 : index + 1;
    }

    arrayLength(args) {
      return this.parseArray(args.INPUTA).length;
    }

    arrayContains(args) {
      const array = this.parseArray(args.INPUTA);
      return array.some((val) => Cast.compare(val, args.INPUTB) === 0);
    }

    arraySum(args) {
      const array = this.parseArray(args.INPUTA);
      return array.reduce((sum, val) => sum + (Number(val) || 0), 0);
    }

    arrayChange(args) {
      const array = this.parseArray(args.INPUTA);
      const amount = Cast.toNumber(args.INPUTC);
      const result = array.map((val) => {
        const num = Cast.toNumber(val);
        switch (args.INPUTB) {
          case "+":
            return num + amount;
          case "-":
            return num - amount;
          case "*":
            return num * amount;
          case "/":
            return amount === 0 ? 0 : num / amount;
          case "^":
            return Math.pow(num, amount);
          default:
            return num;
        }
      });
      return JSON.stringify(result);
    }

    arrayClamp(args) {
      const array = this.parseArray(args.INPUTA);
      const min = Cast.toNumber(args.INPUTB);
      const max = Cast.toNumber(args.INPUTC);
      return JSON.stringify(
        array.map((val) => Math.max(min, Math.min(max, Cast.toNumber(val))))
      );
    }

    arrayIntersection(args) {
      const arrayA = this.parseArray(args.INPUTA);
      const arrayB = this.parseArray(args.INPUTB);
      const result = [];
      for (const item of arrayA) {
        const inB = arrayB.some((val) => Cast.compare(item, val) === 0);
        const alreadyAdded = result.some(
          (val) => Cast.compare(val, item) === 0
        );
        if (inB && !alreadyAdded) {
          result.push(item);
        }
      }
      return JSON.stringify(result);
    }

    getTouchingClonesValuesArray(args, util) {
      const spriteTarget = runtime.getSpriteTargetByName(
        Cast.toString(args.INPUTB)
      );
      if (
        !spriteTarget ||
        !spriteTarget.sprite ||
        !util.target ||
        util.target.drawableID == null
      ) {
        return "[]";
      }
      const variableName = Cast.toString(args.INPUTA);
      const values = [];
      for (const clone of spriteTarget.sprite.clones) {
        if (clone.isOriginal || clone.drawableID == null) continue;
        if (
          !runtime.renderer.isTouchingDrawables(util.target.drawableID, [
            clone.drawableID,
          ])
        ) {
          continue;
        }
        const variable = this.lookupVariable(clone, variableName, "");
        if (variable) values.push(variable.value);
      }
      return JSON.stringify(values);
    }

    arrayVarOfCloneWithVar(args) {
      const matches = this.matchingSpriteClones(
        args.INPUTA,
        args.INPUTB,
        args.INPUTC
      );
      const outputVarName = Cast.toString(args.INPUTD);
      const values = [];
      for (const clone of matches) {
        const variable = this.lookupVariable(clone, outputVarName, "");
        if (variable) {
          values.push(variable.value);
        }
      }
      return JSON.stringify(values);
    }

    cloneRuleDistance(args, util) {
      return this._cloneRuleContext ? this._cloneRuleContext.distance : 0;
    }

    cloneRuleXPosition(args, util) {
      return this._cloneRuleContext ? this._cloneRuleContext.x : 0;
    }

    cloneRuleYPosition(args, util) {
      return this._cloneRuleContext ? this._cloneRuleContext.y : 0;
    }

    arrayCloneValuesWithRule(args, util) {
      if (!Cast.toBoolean(args.RULE)) {
        return "[]";
      }
      const spriteTarget = runtime.getSpriteTargetByName(
        Cast.toString(args.INPUTB)
      );
      if (!spriteTarget || !spriteTarget.sprite) {
        return "[]";
      }
      const variableName = Cast.toString(args.INPUTA);
      const runner = util && util.target;
      const results = [];
      const clones = spriteTarget.sprite.clones;
      for (let i = 0; i < clones.length; i++) {
        const clone = clones[i];
        if (clone.isOriginal) continue;
        const dx = runner ? clone.x - runner.x : 0;
        const dy = runner ? clone.y - runner.y : 0;
        this._cloneRuleContext = {
          distance: Math.hypot(dx, dy),
          x: clone.x,
          y: clone.y,
          clone: clone,
        };
        const variable = this.lookupVariable(clone, variableName, "");
        if (variable) {
          results.push(variable.value);
        }
      }
      this._cloneRuleContext = null;
      return JSON.stringify(results);
    }

    cloneListAsArray(args) {
      const clone = this.getCloneByVariableValue(
        args.INPUTB,
        args.INPUTC,
        args.INPUTD
      );
      const list = this.getCloneList(clone, args.INPUTA);
      return list ? JSON.stringify(list) : "[]";
    }

    arrayAsList(args, util) {
      const listVariable = this.cloneListVariable(
        util.target,
        Cast.toString(args.INPUTA)
      );
      if (!listVariable) {
        return;
      }
      const parsed = this.parseArray(args.INPUTB, null);
      if (parsed) {
        listVariable.value = parsed;
      }
    }

    cloneList(args) {
      const clone = this.getCloneByVariableValue(
        args.INPUTB,
        args.INPUTC,
        args.INPUTD
      );
      const list = this.getCloneList(clone, args.INPUTA);
      if (!list) {
        return "";
      }
      const useSpaces = list.some((item) => String(item).length !== 1);
      return useSpaces ? list.join(" ") : list.join("");
    }

    cloneListAddItem(args) {
      const matches = this.matchingSpriteClones(
        args.INPUTE,
        args.INPUTC,
        args.INPUTD
      );
      for (const clone of matches) {
        const list = this.getCloneList(clone, args.INPUTB);
        if (list) {
          list.push(args.INPUTA);
        }
      }
    }

    cloneListDeleteItem(args) {
      const index = Math.floor(Cast.toNumber(args.INPUTA)) - 1;
      if (index < 0) {
        return;
      }
      const matches = this.matchingSpriteClones(
        args.INPUTC,
        args.INPUTD,
        args.INPUTE
      );
      for (const clone of matches) {
        const list = this.getCloneList(clone, args.INPUTB);
        if (list && index < list.length) {
          list.splice(index, 1);
        }
      }
    }

    cloneListDeleteAll(args) {
      const matches = this.matchingSpriteClones(
        args.INPUTB,
        args.INPUTC,
        args.INPUTD
      );
      for (const clone of matches) {
        const listVariable = this.cloneListVariable(clone, args.INPUTA);
        if (listVariable) {
          listVariable.value = [];
        }
      }
    }

    cloneListToArray(args) {
      const parsed = this.parseArray(args.INPUTE, null);
      if (!parsed) {
        return;
      }
      const matches = this.matchingSpriteClones(
        args.INPUTB,
        args.INPUTC,
        args.INPUTD
      );
      for (const clone of matches) {
        const listVariable = this.cloneListVariable(clone, args.INPUTA);
        if (listVariable) {
          listVariable.value = [...parsed];
        }
      }
    }

    cloneListInsertItem(args) {
      const index = Math.floor(Cast.toNumber(args.INPUTB)) - 1;
      if (index < 0) {
        return;
      }
      const matches = this.matchingSpriteClones(
        args.INPUTD,
        args.INPUTE,
        args.INPUTF
      );
      for (const clone of matches) {
        const list = this.getCloneList(clone, args.INPUTC);
        if (list) {
          list.splice(Math.min(index, list.length), 0, args.INPUTA);
        }
      }
    }

    cloneListReplaceItem(args) {
      const index = Math.floor(Cast.toNumber(args.INPUTA)) - 1;
      if (index < 0) {
        return;
      }
      const matches = this.matchingSpriteClones(
        args.INPUTE,
        args.INPUTC,
        args.INPUTD
      );
      for (const clone of matches) {
        const list = this.getCloneList(clone, args.INPUTB);
        if (list && index < list.length) {
          list[index] = args.INPUTF;
        }
      }
    }

    cloneListItem(args) {
      const clone = this.getCloneByVariableValue(
        args.INPUTE,
        args.INPUTC,
        args.INPUTD
      );
      const list = this.getCloneList(clone, args.INPUTB);
      if (!list) {
        return "";
      }
      const index = Math.floor(Cast.toNumber(args.INPUTA)) - 1;
      return index >= 0 && index < list.length ? list[index] : "";
    }

    cloneListItemNumberOf(args) {
      const clone = this.getCloneByVariableValue(
        args.INPUTC,
        args.INPUTD,
        args.INPUTE
      );
      const list = this.getCloneList(clone, args.INPUTB);
      if (!list) {
        return 0;
      }
      const search = Cast.toString(args.INPUTA);
      const index = list.findIndex((val) => Cast.compare(val, search) === 0);
      return index < 0 ? 0 : index + 1;
    }

    cloneListLength(args) {
      const clone = this.getCloneByVariableValue(
        args.INPUTD,
        args.INPUTB,
        args.INPUTC
      );
      const list = this.getCloneList(clone, args.INPUTA);
      return list ? list.length : 0;
    }

    cloneListContains(args) {
      const clone = this.getCloneByVariableValue(
        args.INPUTC,
        args.INPUTD,
        args.INPUTE
      );
      const list = this.getCloneList(clone, args.INPUTA);
      return list
        ? list.some((val) => Cast.compare(val, args.INPUTB) === 0)
        : false;
    }

    matchingSpriteClones(spriteName, varName, expectedValue) {
      const sprite = runtime.getSpriteTargetByName(Cast.toString(spriteName));
      if (!sprite) return [];
      return sprite.sprite.clones.filter(
        (clone) =>
          !clone.isOriginal &&
          this.matchesCloneVariable(clone, varName, expectedValue)
      );
    }

    getFirstMatchingClone(clones, varName, expectedValue) {
      for (const clone of clones) {
        if (
          !clone.isOriginal &&
          this.matchesCloneVariable(clone, varName, expectedValue)
        ) {
          return clone;
        }
      }
      return null;
    }

    getCloneByVariableValue(spriteName, varName, expectedValue) {
      const sprite = runtime.getSpriteTargetByName(Cast.toString(spriteName));
      if (!sprite) return null;
      for (const clone of sprite.sprite.clones) {
        if (
          !clone.isOriginal &&
          this.matchesCloneVariable(clone, varName, expectedValue)
        ) {
          return clone;
        }
      }
      return null;
    }

    lookupVariable(target, name, type = "") {
      if (!target) return null;
      const exactName = Cast.toString(name);
      for (const v of Object.values(target.variables)) {
        if (v.type === type && v.name === exactName) return v;
      }
      return null;
    }

    matchesCloneVariable(clone, name, expectedValue) {
      const variable = this.lookupVariable(clone, name, "");
      return variable && Cast.compare(variable.value, expectedValue) === 0;
    }

    cloneListVariable(clone, name) {
      const variable = this.lookupVariable(clone, name, "list");
      if (variable && Array.isArray(variable.value)) return variable;
      return null;
    }

    getCloneList(clone, listName) {
      const variable = this.cloneListVariable(clone, listName);
      return variable ? variable.value : null;
    }

    setCloneCostume(clone, costumeInput) {
      const inputStr = Cast.toString(costumeInput);
      const costumes = clone.getCostumes();
      let costumeIndex = clone.getCostumeIndexByName(inputStr);
      if (costumeIndex < 0) {
        const costumeNumber = Math.floor(Cast.toNumber(inputStr)) - 1;
        if (costumeNumber >= 0 && costumeNumber < costumes.length) {
          costumeIndex = costumeNumber;
        }
      }
      if (costumeIndex >= 0) clone.setCostume(costumeIndex);
    }

    isCloneShowing(clone) {
      if (!clone || !clone.visible || clone.effects.ghost === 100) return false;
      const bounds = clone.getBounds();
      const halfWidth = runtime.stageWidth / 2;
      const halfHeight = runtime.stageHeight / 2;
      return !(
        bounds.left > halfWidth ||
        bounds.right < -halfWidth ||
        bounds.bottom > halfHeight ||
        bounds.top < -halfHeight
      );
    }

    parseArray(input, fallback = []) {
      try {
        const parsed = JSON.parse(Cast.toString(input));
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
      return fallback;
    }

    getVariables() {
      if (typeof Blockly === "undefined") {
        return [{ text: "", value: "" }];
      }
      const variables = Blockly.getMainWorkspace()
        .getVariableMap()
        .getVariablesOfType("")
        .filter((model) => model.isLocal)
        .map((model) => ({ text: model.name, value: model.name }));
      return variables.length > 0 ? variables : [{ text: "", value: "" }];
    }

    getLists() {
      if (typeof Blockly === "undefined") {
        return [""];
      }
      const lists = Blockly.getMainWorkspace()
        .getVariableMap()
        .getVariablesOfType("list")
        .map((model) => model.name);
      return lists.length > 0 ? lists : [""];
    }

    getSprites() {
      const spriteNames = [];
      const editingTarget = runtime.getEditingTarget();
      for (let i = 1; i < runtime.targets.length; i++) {
        const target = runtime.targets[i];
        if (!target.isOriginal) {
          continue;
        }
        const name = target.getName();
        const display =
          editingTarget === target
            ? Scratch.translate({
                default: "myself",
                description:
                  "Item in a dropdown that refers to the current sprite",
              })
            : name;
        spriteNames.push({ text: display, value: name });
      }
      return spriteNames.length > 0
        ? spriteNames
        : [{ text: "", value: 0 }];
    }
  }
  
  const clonesExtension = new clonesPlusPlusPlus();
  clonesExtension._cloneRuleContext = null;
  runtime.cloneRuleCompilerHelpers = {
    getRunner: function () {
      const threads = runtime.threads;
      if (threads && threads.length) {
        for (let i = threads.length - 1; i >= 0; i--) {
          if (threads[i] && threads[i].target) return threads[i].target;
        }
      }
      const seq = runtime.sequencer;
      if (seq && seq.activeThread && seq.activeThread.target) {
        return seq.activeThread.target;
      }
      return runtime.getEditingTarget() || runtime.getTargetForStage();
    },
    getClones: function (spriteName) {
      const name = Cast.toString(spriteName);
      const sprite = runtime.getSpriteTargetByName(name);
      if (!sprite || !sprite.sprite) return [];
      const out = [];
      const clones = sprite.sprite.clones;
      for (let i = 0; i < clones.length; i++) {
        if (!clones[i].isOriginal) out.push(clones[i]);
      }
      return out;
    },
    setContext: function (distance, x, y, clone) {
      clonesExtension._cloneRuleContext = {
        distance: distance,
        x: x,
        y: y,
        clone: clone,
      };
    },
    clearContext: function () {
      clonesExtension._cloneRuleContext = null;
    },
    getDistance: function () {
      const ctx = clonesExtension._cloneRuleContext;
      return ctx ? ctx.distance : 0;
    },
    getX: function () {
      const ctx = clonesExtension._cloneRuleContext;
      return ctx ? ctx.x : 0;
    },
    getY: function () {
      const ctx = clonesExtension._cloneRuleContext;
      return ctx ? ctx.y : 0;
    },
    getVarValue: function (clone, varName) {
      const variable = clonesExtension.lookupVariable(
        clone,
        Cast.toString(varName),
        ""
      );
      return variable ? variable.value : undefined;
    },
  };

  Scratch.extensions.register(new clonesPlusPlusPlus());
})(Scratch);
